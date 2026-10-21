# Python ChatGPT starter

Requires Python 3.10+, Node.js 22.12+, npm and a supported OS keyring.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m siwc_kit setup-runtime --kit vendor/siwc-kit.tgz --directory .runtime
python main.py --status
python main.py --prompt "Explain something interesting in three sentences."
```

On Windows activate with .venv\Scripts\activate instead. Run these commands from
this directory. Setup installs the Node runtime from the bundled archive; its npm
dependencies are downloaded normally, with installation scripts disabled. No API
key is needed. First sign-in opens your system browser. The demo uses the first
available model and shows provisional deltas, then confirms completion.

Change app.config.json and main.py for your feature. Keep appId stable after
distribution. The runtime and Python package are bundled in vendor/; keep both
in source control. Credentials are local, encrypted with a key in the OS keyring.
Sessions are separate from the Electron starter's OS encryption format. A headless
machine without a supported keyring needs an explicit OS-backed provider.

Use the bundled .agents/skills/siwc-kit skill for future agent changes. This
distribution uses the DevKit Noncommercial License in LICENSE. Real OAuth,
OS-keyring access and inference require interactive verification.
