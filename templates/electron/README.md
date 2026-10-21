# Local ChatGPT app

```sh
npm install
npm start
```

Requires Node 22.12+ and npm. `npm start` typechecks and builds the app, then
launches Electron. Click Continue with ChatGPT and finish sign-in in your browser.
Once plan permission is enabled, choose an available model and send a prompt.
The app displays completed response text. No API key is required.

Customize app.config.json, then replace the example request's instructions in
electron/main.ts and the UI in src/main.tsx. Keep appId stable after distribution.
Account credentials are encrypted with OS-backed Electron safeStorage, under the
app's own user-data directory. The renderer has no direct credential access.

Use the bundled .agents/skills/siwc-kit/SKILL.md for future agent work.
The SDK is pinned in vendor/siwc-kit.tgz; keep that file in source control.
It contains the runtime, React components, license, notices and upstream provenance.

`npm run build` checks both processes and builds without opening OAuth.
Manual sign-in and completed inference are required to verify your account's
access. Before release, verify restart persistence, account switching, disabled
permission, cancellation, OS storage failures and sign-out. Desktop installers
and signing/notarization are not configured by this starter.

This starter and bundled DevKit use the Sign-in with ChatGPT DevKit Noncommercial
License v1.0 in LICENSE. Dependencies and branded assets retain their own terms.
