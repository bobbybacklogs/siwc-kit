import base64
import json
import os
from pathlib import Path
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from cryptography.fernet import Fernet
from siwc_kit import ChatGPT, SIWCError, OSKeyringEncryption

ROOT = Path(__file__).resolve().parents[2]
RUNTIME = ROOT / "bin/python-runtime.mjs"


class SyntheticEncryption:
    """Authenticated in-memory test provider; never used by a real application."""
    id = "synthetic-fernet-test"

    def __init__(self):
        self.cipher = Fernet(Fernet.generate_key())

    def is_available(self):
        return True

    def encrypt(self, value):
        return self.cipher.encrypt(value.encode())

    def decrypt(self, value):
        return self.cipher.decrypt(value).decode()


class ClientTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.provider = SyntheticEncryption()

    def tearDown(self):
        self.temp.cleanup()

    def client(self, **kwargs):
        return ChatGPT(app_id="python-tests", app_name="Python Tests", storage_dir=self.directory,
                       runtime_path=RUNTIME, credential_encryption=self.provider, **kwargs)

    def seed(self, *, encrypted=False, sharing=True):
        record = {"version": 2, "activeProfileId": "profile-1", "pendingRegistrations": [], "profiles": [{
            "version": 1, "id": "profile-1", "label": "Synthetic profile", "clientId": "synthetic_client",
            "status": "connected", "scopes": ["openid"] + (["chatgpt.tokens.use.direct"] if sharing else []),
            "savedAt": "2026-10-21T00:00:00.000Z", "subject": "synthetic-subject",
            "identity": {"email": "synthetic@example.invalid"},
            "credentials": {"accessToken": "synthetic-secret-access", "refreshToken": "synthetic-secret-refresh", "expiresAt": int(time.time() * 1000) + 3_600_000},
        }]}
        if encrypted:
            record = {"version": 3, "provider": self.provider.id, "ciphertext": base64.b64encode(self.provider.encrypt(json.dumps(record))).decode()}
        path = self.directory / "chatgpt-auth.json"
        path.write_text(json.dumps(record))
        path.chmod(0o600)

    def mock_network(self, *, terminal="completed", hang=False):
        path = self.directory / "mock-network.mjs"
        path.write_text("""
globalThis.fetch = async (url, init) => {
 if (String(url).endsWith('/models')) return new Response(JSON.stringify({models:[{slug:'test-model',display_name:'Test Model',visibility:'list'}]}));
 if (!String(url).endsWith('/responses')) throw new Error('Unexpected network request');
 const body=JSON.parse(init.body);
 if(body.store!==false || body.stream!==true) throw new Error('Wrong inference settings');
 const events=[{type:'response.output_text.delta',delta:'Hello '},{type:'response.output_text.delta',delta:'Python!'}];
 const terminal=TERMINAL;
 if(terminal==='completed' && !HANG) events.push({type:'response.completed',response:{status:'completed'}});
 if(terminal==='failed') events.push({type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded',message:'synthetic'}}});
 return new Response(new ReadableStream({
   start(controller) {
     for(const event of events) controller.enqueue(new TextEncoder().encode('data: '+JSON.stringify(event)+'\\n\\n'));
     if(HANG) init.signal.addEventListener('abort',()=>controller.error(new DOMException('Aborted','AbortError')),{once:true});
     else controller.close();
   }
 }),{headers:{'content-type':'text/event-stream'}});
};
""".replace("TERMINAL", json.dumps(terminal)).replace("HANG", "true" if hang else "false"))
        return patch.dict(os.environ, {"NODE_OPTIONS": f"--import={path.as_uri()}"})

    def test_actual_runtime_safe_disconnected_state_and_process_cleanup(self):
        with self.client() as client:
            process = client._process
            session = client.get_session()
            self.assertEqual(session.status, "disconnected")
            self.assertFalse(session.sharing)
            self.assertEqual(client.list_profiles(), [])
            with self.assertRaises(SIWCError) as failure:
                client.list_models()
            self.assertEqual(failure.exception.code, "sign_in_required")
        self.assertIsNotNone(process.poll())
        client.close()
        with self.assertRaises(SIWCError) as failure:
            client.get_session()
        self.assertEqual(failure.exception.code, "client_closed")

    def test_encryption_rpc_migrates_and_reopens_without_exposing_tokens(self):
        self.seed(sharing=False)
        with self.client() as client:
            session = client.get_session()
            self.assertEqual(session.profile_id, "profile-1")
            self.assertNotIn("synthetic-secret", repr(session))
            profiles = client.list_profiles()
            self.assertEqual(profiles[0].identity["email"], "synthetic@example.invalid")
            with self.assertRaises(SIWCError) as failure:
                client.list_models()
            self.assertEqual(failure.exception.code, "sharing_not_enabled")
        raw = (self.directory / "chatgpt-auth.json").read_text()
        self.assertEqual(json.loads(raw)["version"], 3)
        self.assertNotIn("synthetic-secret", raw)
        with self.client() as client:
            self.assertEqual(client.get_session().status, "connected")

    def test_streaming_models_and_terminal_completion_across_real_process(self):
        self.seed(encrypted=True)
        with self.mock_network(), self.client() as client:
            model = client.list_models()[0]
            self.assertEqual(model.display_name, "Test Model")
            deltas = []
            response = client.stream_response(model=model.slug, input="Synthetic request", on_delta=deltas.append)
            self.assertEqual(deltas, ["Hello ", "Python!"])
            self.assertEqual(response.text, "Hello Python!")

    def test_stream_failure_and_missing_completion_are_not_success(self):
        for terminal, code in [("failed", "subscription_sharing_usage_limit_exceeded"), ("missing", "stream_interrupted")]:
            with self.subTest(terminal=terminal):
                self.seed(encrypted=True)
                with self.mock_network(terminal=terminal), self.client() as client:
                    with self.assertRaises(SIWCError) as failure:
                        client.stream_response(model="test-model", input="Synthetic request")
                    self.assertEqual(failure.exception.code, code)

    def test_cancellation_from_another_thread(self):
        self.seed(encrypted=True)
        started = threading.Event()
        with self.mock_network(hang=True), self.client() as client:
            errors = []
            def ask():
                try:
                    client.stream_response(model="test-model", input="Synthetic request", on_delta=lambda _: started.set())
                except SIWCError as error:
                    errors.append(error.code)
            worker = threading.Thread(target=ask)
            worker.start()
            self.assertTrue(started.wait(5))
            client.cancel()
            worker.join(timeout=5)
            self.assertFalse(worker.is_alive())
            self.assertEqual(errors, ["cancelled"])

    def test_callback_failure_cancels_without_deadlock(self):
        self.seed(encrypted=True)
        with self.mock_network(hang=True), self.client() as client:
            def callback(_):
                client.get_session()
            with self.assertRaises(SIWCError) as failure:
                client.stream_response(model="test-model", input="Synthetic request", on_delta=callback)
            self.assertEqual(failure.exception.code, "callback_failed")

    def test_decryption_failure_preserves_file(self):
        self.seed(encrypted=True)
        before = (self.directory / "chatgpt-auth.json").read_bytes()
        self.provider.cipher = Fernet(Fernet.generate_key())
        with self.client() as client:
            self.assertFalse(client.get_session().sharing)
            with self.assertRaises(SIWCError):
                client.list_profiles()
        self.assertEqual((self.directory / "chatgpt-auth.json").read_bytes(), before)

    def test_timeout_requests_cancellation(self):
        self.seed(encrypted=True)
        with self.mock_network(hang=True), self.client() as client:
            with self.assertRaises(SIWCError) as failure:
                client.stream_response(model="test-model", input="Synthetic request", timeout=0.5)
            self.assertEqual(failure.exception.code, "timeout")

    def test_disconnect_clears_tokens_but_reports_unconfirmed_revocation(self):
        self.seed(encrypted=True)
        with self.mock_network(), self.client() as client:
            with self.assertRaises(SIWCError) as failure:
                client.disconnect()
            self.assertEqual(failure.exception.code, "revocation_failed")
            self.assertEqual(client.get_session().status, "disconnected")
            self.assertEqual(client.list_profiles()[0].id, "profile-1")
        envelope = json.loads((self.directory / "chatgpt-auth.json").read_text())
        plaintext = self.provider.decrypt(base64.b64decode(envelope["ciphertext"]))
        self.assertNotIn("synthetic-secret", plaintext)


class KeyringTests(unittest.TestCase):
    def test_refuses_plaintext_backend(self):
        with tempfile.TemporaryDirectory() as directory, patch("siwc_kit.storage.keyring.get_keyring", return_value=object()):
            provider = OSKeyringEncryption("test", Path(directory))
            self.assertFalse(provider.is_available())
            with self.assertRaises(RuntimeError):
                provider.encrypt("synthetic-secret")

    def test_key_reuse_and_missing_key_decrypt_preserves_keyring(self):
        saved = {}
        backend = type("Keyring", (), {"__module__": "keyring.backends.macOS", "priority": 1,
                                      "get_password": lambda self, service, user: saved.get((service, user)),
                                      "set_password": lambda self, service, user, value: saved.__setitem__((service, user), value)})()
        with tempfile.TemporaryDirectory() as directory, patch("siwc_kit.storage.keyring.get_keyring", return_value=backend):
            a = OSKeyringEncryption("test", Path(directory))
            b = OSKeyringEncryption("test", Path(directory))
            ciphertext = a.encrypt("synthetic-secret")
            self.assertEqual(b.decrypt(ciphertext), "synthetic-secret")
            self.assertEqual(len(saved), 1)
            saved.clear()
            with self.assertRaises(RuntimeError):
                b.decrypt(ciphertext)
            self.assertEqual(saved, {})


if __name__ == "__main__":
    unittest.main()
