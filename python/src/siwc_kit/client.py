from __future__ import annotations

import base64
from concurrent.futures import Future, TimeoutError as FutureTimeout
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import threading
from typing import Any, Callable
from uuid import uuid4

from .storage import CredentialEncryption, OSKeyringEncryption
from .types import Model, Profile, Response, Session


class SIWCError(Exception):
    def __init__(self, code: str, message: str, *, retryable: bool = False, details: dict[str, Any] | None = None):
        super().__init__(message)
        self.code = code
        self.retryable = retryable
        self.details = details or {}
        self.status = self.details.get("status")
        self.request_id = self.details.get("requestId")


def default_runtime() -> Path:
    if os.environ.get("SIWC_KIT_RUNTIME"):
        return Path(os.environ["SIWC_KIT_RUNTIME"]).expanduser().resolve()
    checkout = Path(__file__).resolve().parents[3] / "bin/python-runtime.mjs"
    if checkout.is_file():
        return checkout
    executable = shutil.which("siwc-python-runtime")
    if executable:
        return Path(executable).resolve()
    return Path.home() / ".local/share/siwc-kit/runtime/node_modules/@cass/siwc-kit/bin/python-runtime.mjs"


class ChatGPT:
    """Synchronous Python API. One private Node child per context-managed instance.

    Use cancel() from another thread to interrupt sign-in or inference. Delta
    callbacks run on the reader thread and must not call back into this client.
    close() stops the runtime; it does not sign the account out.
    """

    def __init__(self, *, app_id: str, app_name: str, storage_dir: str | Path | None = None,
                 runtime_path: str | Path | None = None, node: str = "node",
                 credential_encryption: CredentialEncryption | None = None):
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{0,99}", app_id):
            raise ValueError("Use a stable lowercase app_id.")
        if not app_name.strip() or len(app_name) > 120 or any(ord(c) < 32 for c in app_name):
            raise ValueError("Use a short, readable app_name.")
        runtime = Path(runtime_path).expanduser().resolve() if runtime_path else default_runtime()
        if not runtime.is_file():
            raise SIWCError("runtime_missing", "Install the Node runtime with python -m siwc_kit setup-runtime --kit <archive>, or set runtime_path.")
        self.storage_dir = Path(storage_dir or Path.home() / ".config" / app_id).expanduser().resolve()
        self._encryption = credential_encryption or OSKeyringEncryption(app_id, self.storage_dir)
        self._lock = threading.Lock()
        self._pending: dict[str, dict[str, Any]] = {}
        self._closed = False
        try:
            version = subprocess.check_output([node, "--version"], text=True).strip().lstrip("v")
            if tuple(int(v) for v in version.split(".")[:3]) < (22, 12, 0):
                raise SIWCError("node_version", "Node.js 22.12 or newer is required.")
            self._process = subprocess.Popen([node, str(runtime)], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                             stderr=subprocess.DEVNULL, text=True, encoding="utf8", bufsize=1)
        except OSError:
            raise SIWCError("node_missing", "Install Node.js 22.12 or newer, or provide node=<executable>.") from None
        self._reader = threading.Thread(target=self._read, name="siwc-runtime", daemon=True)
        self._reader.start()
        try:
            result = self._call("init", {"appId": app_id, "appName": app_name, "storageDir": str(self.storage_dir),
                                         "encryptionId": self._encryption.id}, timeout=20)
            if result.get("protocol") != 1:
                raise SIWCError("protocol_mismatch", "Install a compatible SIWC Kit runtime.")
        except BaseException:
            self.close()
            raise

    def _send(self, message: dict[str, Any]) -> None:
        encoded = json.dumps(message, ensure_ascii=True, allow_nan=False) + "\n"
        with self._lock:
            if self._closed:
                raise SIWCError("client_closed", "The ChatGPT client is closed.")
            try:
                self._process.stdin.write(encoded)
                self._process.stdin.flush()
            except (OSError, ValueError):
                raise SIWCError("runtime_closed", "The local Node runtime stopped.") from None

    def _storage_reply(self, message: dict[str, Any]) -> None:
        try:
            operation = message["operation"]
            if operation == "available":
                value = self._encryption.is_available()
            elif operation == "encrypt":
                value = base64.b64encode(self._encryption.encrypt(message["value"])).decode("ascii")
            elif operation == "decrypt":
                value = self._encryption.decrypt(base64.b64decode(message["value"], validate=True))
            else:
                raise ValueError("Unknown storage operation.")
            self._send({"type": "storage_result", "id": message["id"], "ok": True, "value": value})
        except Exception:
            # Provider exceptions may contain secrets. Return no exception text.
            self._send({"type": "storage_result", "id": message["id"], "ok": False})

    def _read(self) -> None:
        try:
            for line in self._process.stdout:
                message = json.loads(line)
                if message.get("type") == "storage":
                    self._storage_reply(message)
                    continue
                with self._lock:
                    item = self._pending.get(message.get("id"))
                if item is None:
                    continue
                if message.get("type") == "delta":
                    if item["callback"] and not item.get("callback_failed"):
                        try:
                            item["callback"](message["value"])
                        except Exception:
                            item["callback_failed"] = True
                            self._send({"type": "command", "id": str(uuid4()), "method": "cancel"})
                elif message.get("type") == "result":
                    future = item["future"]
                    if item.get("callback_failed"):
                        future.set_exception(SIWCError("callback_failed", "The response callback failed; the request was cancelled."))
                    elif message.get("ok"):
                        future.set_result(message.get("value"))
                    else:
                        error = message.get("error", {})
                        future.set_exception(SIWCError(error.get("code", "runtime_error"), error.get("message", "Runtime error."),
                                                       retryable=error.get("retryable", False), details=error))
        except Exception:
            pass  # Never include raw protocol lines in diagnostics.
        finally:
            with self._lock:
                for item in self._pending.values():
                    if not item["future"].done():
                        item["future"].set_exception(SIWCError("runtime_closed", "The local Node runtime stopped."))

    def _call(self, method: str, params: dict[str, Any] | None = None, *, timeout: float = 90,
              on_delta: Callable[[str], None] | None = None) -> Any:
        if threading.current_thread() is self._reader:
            raise SIWCError("callback_reentry", "Do not call the client from an on_delta callback.")
        identifier = str(uuid4())
        future: Future[Any] = Future()
        with self._lock:
            self._pending[identifier] = {"future": future, "callback": on_delta}
        try:
            self._send({"type": "command", "id": identifier, "method": method, "params": params or {}})
            return future.result(timeout=timeout)
        except FutureTimeout:
            try:
                self._send({"type": "command", "id": str(uuid4()), "method": "cancel"})
            except SIWCError:
                pass
            raise SIWCError("timeout", "The local operation timed out and cancellation was requested.", retryable=True) from None
        except KeyboardInterrupt:
            self.cancel()
            raise
        finally:
            with self._lock:
                self._pending.pop(identifier, None)

    def get_session(self) -> Session:
        return Session.from_wire(self._call("get_session"))

    def sign_in(self, *, new_profile: bool = False, profile_id: str | None = None,
                reconsent: bool = False, label: str | None = None, timeout: float = 660) -> Session:
        if not self._encryption.is_available():
            raise SIWCError("storage_encryption_unavailable", "A supported OS credential store is required before sign-in.")
        params: dict[str, Any] = {"newProfile": new_profile, "reconsent": reconsent}
        if profile_id is not None:
            params["profileId"] = profile_id
        if label is not None:
            params["label"] = label
        return Session.from_wire(self._call("sign_in", params, timeout=timeout))

    def list_profiles(self) -> list[Profile]:
        return [Profile(p["id"], p["label"], p["status"], p["sharing"], p.get("identity"),
                        p.get("pending", False), p.get("requiresNewRegistration", False)) for p in self._call("list_profiles")]

    def select_profile(self, profile_id: str) -> Session:
        return Session.from_wire(self._call("select_profile", {"profileId": profile_id}))

    def list_models(self) -> list[Model]:
        return [Model(m["slug"], m["displayName"]) for m in self._call("list_models")]

    def stream_response(self, *, model: str, input: str | list[dict[str, str]], instructions: str | None = None,
                        on_delta: Callable[[str], None] | None = None, timeout: float = 240) -> Response:
        params: dict[str, Any] = {"model": model, "input": input}
        if instructions is not None:
            params["instructions"] = instructions
        value = self._call("stream_response", params, timeout=timeout, on_delta=on_delta)
        return Response(value["text"])

    def cancel(self) -> None:
        self._call("cancel", timeout=10)

    def disconnect(self) -> None:
        self._call("disconnect")

    def close(self) -> None:
        if threading.current_thread() is self._reader:
            raise SIWCError("callback_reentry", "Close the client outside its callback.")
        with self._lock:
            if self._closed:
                return
            self._closed = True
            self._process.stdin.close()
        try:
            self._process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self._process.kill()
            self._process.wait(timeout=5)
        self._reader.join(timeout=5)
        self._process.stdout.close()

    def __enter__(self) -> "ChatGPT":
        return self

    def __exit__(self, *args: object) -> None:
        self.close()
