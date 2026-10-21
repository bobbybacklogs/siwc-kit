# SIWC Python starter

Use .agents/skills/siwc-kit/SKILL.md and its Python reference for sign-in,
account management and AI requests. Keep app identity in app.config.json stable.

The siwc_kit Python package owns an OS-keyring encryption provider and a private
Node child running the shared DevKit. Never replace this with copied credentials
from another app, an API key, plaintext storage or a public HTTP token proxy.

Run python main.py --status for a no-network smoke check after runtime setup.
Live sign-in and completed inference must be verified interactively.
