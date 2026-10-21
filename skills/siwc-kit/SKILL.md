---
name: siwc-kit
description: Integrate ChatGPT sign-in and ChatGPT plan usage into local TypeScript or Python apps using SIWC Kit. Use for adding the kit, adapting its Electron or Python starter, or changing account and request flows.
---

# SIWC Kit

Reuse @cass/siwc-kit instead of reimplementing OAuth. This is a local package,
not a published npm dependency. It wraps a pinned copy of OpenAI's DevKit.

Read [references/integration.md](references/integration.md) for installation,
API examples, starter wiring, and validation. In a generated starter, the package
is installed from vendor/siwc-kit.tgz. In an existing app, use a packed copy of
the kit; do not install an unrelated registry package with the same name.

For Python apps, read [references/python.md](references/python.md). Use the
siwc_kit Python wrapper and its private Node child; keep OAuth in the shared
runtime. Generate with --template python. Python needs Node and an OS-backed
encryption provider; it is not a pure-Python replacement for the DevKit.

Essential decisions:

- Construct one createLocalChatGPT instance in a trusted local Node process.
  It enables host-ID sending and chooses an available loopback callback port.
  Supply a stable appId, consistent appName, absolute storageDir, and OS-backed
  credentialEncryption. Electron apps can use createElectronEncryption after
  app.whenReady(). If OS encryption is unavailable, explain the failure; do not
  replace it with plaintext or a fixed key.
- Use the runtime's signIn, listProfiles, selectProfile, disconnect and
  cancelSignIn methods. Request reconsent only after an explicit enable-sharing
  action. Treat session.sharing as the permission gate; connected identity alone
  does not authorize inference. Reuse saved profiles and client registrations.
- Discover models with listModels for the selected account. Clear cached models
  and generated output when switching accounts. Never hardcode a model as an
  entitlement assumption.
- Use streamResponse with model, input, optional instructions, signal and onDelta.
  The runtime handles refresh, store:false, stream:true, and terminal completion.
  UI deltas are provisional until the promise resolves. V1 exposes text messages,
  not arbitrary Responses API fields or hosted tools.
- Keep tokens, encryption providers and files out of renderer state, browser
  storage, logs, URLs, telemetry and source control. Expose narrow typed operations
  over validated IPC; never expose a generic fetch, shell command or token getter.
- Preserve structured ChatGPTError diagnostics. Usage-limit failures should link
  to CHATGPT_USAGE_URL. Temporary failures must not erase credentials; sign-out
  may report unconfirmed remote revocation. Never switch to API billing silently.
- Preserve the bundled DevKit license and notices. Runtime service eligibility
  and code licensing are separate. Do not label the DevKit MIT or Apache.

Test changed behavior with synthetic credentials and mocked network calls. Build
and test the generated app outside the kit directory. Report live OAuth, OS
encryption, model access and completed inference only when actually verified.
Follow the user's existing authorization; this skill does not require a new
approval step or API-key setup for the chosen ChatGPT OAuth flow.
