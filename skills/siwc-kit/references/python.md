# Python integration

Generate from a built kit checkout:

```sh
node bin/create.mjs ../my-python-app --template python --app-id my-python-app --app-name "My Python App"
```

The new directory includes a README, main.py, app.config.json, a local Python
package under vendor/siwc-python and a Node archive at vendor/siwc-kit.tgz.
Create a virtual environment, pip install -r requirements.txt, then run
python -m siwc_kit setup-runtime --kit vendor/siwc-kit.tgz --directory .runtime.
The generated main.py uses that private .runtime directory explicitly. No API key.

In another Python app, install the local Python package or built wheel. Install
the trusted npm kit archive once with python -m siwc_kit setup-runtime --kit
<archive>. Set runtime_path if installing it outside the default runtime directory.
Both package names are local; do not install guessed registry packages.

```python
from siwc_kit import ChatGPT

with ChatGPT(app_id="my-app", app_name="My App") as client:
    session = client.get_session()
    # In an explicit user connect handler:
    if session.status != "connected":
        session = client.sign_in()
    if not session.sharing:
        raise RuntimeError("ChatGPT plan permission is required.")
    models = client.list_models()
    if not models:
        raise RuntimeError("No available models.")
    response = client.stream_response(model=models[0].slug, input="Hello!")
    # Returned text confirms terminal completion; on_delta output is provisional.
```

Methods use snake_case; returned Session, Profile, Model and Response are typed
dataclasses. Use sign_in(new_profile=True) to add an account,
select_profile(profile_id) to switch, and sign_in(reconsent=True) only after an
explicit enable-sharing action. Refresh the model choices when switching.

Use a context manager or close() to stop the subprocess. close() preserves login;
disconnect() revokes/removes selected tokens. Call cancel() from another thread
to cancel a running sign-in or inference. All methods block; use asyncio.to_thread
for async application integration. on_delta callbacks run on the reader thread
and must not call this client. A callback failure requests cancellation and raises
SIWCError. Preserve its code, retryable, status, request_id and details.

Default storage is ~/.config/<app_id>; the encryption key stays in the OS keyring.
Python's format is separate from Electron safeStorage: never share their storage
directories. Headless runtimes still need a supported OS-backed provider; never
substitute plaintext/keyrings.alt, copy another app's session, or log pipe traffic.
The default provider accepts built-in macOS, Windows, Secret Service and KWallet
backends and refuses other providers. A custom provider needs stable id,
is_available(), encrypt(str)->bytes and decrypt(bytes)->str.

Validation: install Python dependencies into a virtual environment, run
python -m unittest discover -s python/tests -v from the kit checkout, and run
python main.py --status in a generated app. Test callbacks, cancellation and
terminal failure with synthetic network fixtures. Real OS-keyring access, OAuth
and inference must be verified interactively before claiming they work.
