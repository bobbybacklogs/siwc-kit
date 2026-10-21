# SIWC Kit for Python

A typed, synchronous Python interface to the same Node/DevKit runtime used by
the TypeScript kit. Requires Python 3.10+, Node 22.12+ and npm. It is not a
pure-Python OAuth implementation and is not published on PyPI.

For a standalone starter, run from the kit checkout:

```sh
npm run build
node bin/create.mjs ../my-python-app --template python --app-id my-python-app --app-name "My Python App"
```

Follow the generated README. The new app includes Python package source, the
Node runtime archive and the agent skill, with no dependency on this checkout.

For an existing project:

```sh
# Use your project's virtual environment:
python -m pip install /path/to/siwc-kit/python
# Pack the Node kit with npm pack, then install its runtime once:
python -m siwc_kit setup-runtime --kit /path/to/cass-siwc-kit-0.2.0.tgz
```

```python
from siwc_kit import ChatGPT, SIWCError

with ChatGPT(app_id="my-app", app_name="My App") as chatgpt:
    session = chatgpt.get_session()
    if session.status != "connected":
        session = chatgpt.sign_in()  # Explicit connect action; system browser.
    if not session.sharing:
        raise RuntimeError("Enable ChatGPT plan usage before making requests.")
    models = chatgpt.list_models()
    if not models:
        raise RuntimeError("No available models.")
    result = chatgpt.stream_response(
        model=models[0].slug,
        input="Hello!",
        instructions="Be concise.",
        on_delta=lambda text: print(text, end="", flush=True),
    )
    # Deltas are provisional; the returned result confirms response.completed.
    print(result.text)
```

Methods: get_session, sign_in, list_profiles, select_profile, list_models,
stream_response, cancel, disconnect, close. Returned Session, Profile, Model and
Response values are dataclasses with snake_case fields. SIWCError exposes code,
retryable, status, request_id and structured details.

sign_in supports new_profile, profile_id, label and reconsent. Only request
reconsent after the user explicitly chooses to enable plan usage. close stops
the child process without signing out; disconnect removes the selected tokens
and attempts remote revocation. cancel may be called from another thread.
Calls are synchronous: for asyncio apps, use asyncio.to_thread. Delta callbacks
run on the reader thread and must not reenter the client. Callback failures
cancel the operation. Timeouts request cancellation; do not assume completion.

runtime_path accepts the path to bin/python-runtime.mjs in an installed npm kit.
SIWC_KIT_RUNTIME can also set this non-secret path. Editable checkout installs
find the runtime automatically. A custom installation directory passed to
setup-runtime needs an explicit runtime_path. The default setup directory is
~/.local/share/siwc-kit/runtime; default credential directory is ~/.config/<app_id>.

## Credentials

Python and Node communicate over private inherited subprocess pipes, not HTTP.
Only the trusted parent and child receive credential-encryption RPC messages.
Never log raw protocol lines. API operations return safe account/session values;
there is no public token getter.

OSKeyringEncryption stores a Fernet encryption key in a supported OS keyring.
Encrypted sessions remain in the DevKit's protected local store. It accepts
macOS Keychain, Windows Credential Locker, Secret Service and KWallet backends;
plaintext, null and third-party file backends are refused. Missing keys cannot
decrypt existing files and are never regenerated on decryption. Key creation
is serialized with a local file lock. Locked keyrings can require OS interaction.

For another OS-backed store, supply credential_encryption implementing a stable
id, is_available(), encrypt(str)->bytes, decrypt(bytes)->str. Never use a test
provider in a real app. This format is separate from Electron safeStorage;
do not point the two at the same credential directory.

See the shared agent skill's Python reference for integration and verification.
This package uses the DevKit Noncommercial License in LICENSE. Its license does
not replace the separate licenses of Python dependencies. Builds and synthetic
tests do not establish real OAuth access, OS-keyring operation or entitlement.
