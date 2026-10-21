"""Interactive example; --status performs no sign-in or inference."""
import argparse
import json
from pathlib import Path
import sys

from siwc_kit import ChatGPT, SIWCError

root = Path(__file__).resolve().parent
config = json.loads((root / "app.config.json").read_text())
parser = argparse.ArgumentParser()
parser.add_argument("--status", action="store_true", help="Show connection status without signing in or making AI requests.")
parser.add_argument("--prompt", default="Explain something interesting in three sentences.")
args = parser.parse_args()

try:
    with ChatGPT(app_id=config["appId"], app_name=config["appName"],
                 runtime_path=root / ".runtime/node_modules/@cass/siwc-kit/bin/python-runtime.mjs") as chatgpt:
        session = chatgpt.get_session()
        if args.status:
            print(f"Connection: {session.status}; ChatGPT plan usage: {session.sharing}")
        else:
            if session.status != "connected":
                print("Continue with ChatGPT in your browser.")
                session = chatgpt.sign_in()
            if not session.sharing:
                answer = input("Enable ChatGPT plan usage? [y/N] ")
                if answer.lower() != "y":
                    sys.exit("ChatGPT plan usage is disabled.")
                session = chatgpt.sign_in(reconsent=True)
                if not session.sharing:
                    sys.exit("ChatGPT plan permission was not granted.")
            models = chatgpt.list_models()
            if not models:
                sys.exit("No models are available for this account.")
            print(f"Using ChatGPT plan · {models[0].display_name}")
            result = chatgpt.stream_response(model=models[0].slug, input=args.prompt,
                                             on_delta=lambda text: print(text, end="", flush=True))
            print("\n[Completed]")
except SIWCError as error:
    print(f"{error.code}: {error}", file=sys.stderr)
    if "usage_limit" in error.code:
        print("Manage usage: https://chatgpt.com/settings/usage", file=sys.stderr)
    sys.exit(1)
except KeyboardInterrupt:
    sys.exit("Cancelled.")
