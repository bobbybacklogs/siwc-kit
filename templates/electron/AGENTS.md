# ChatGPT plan integration

Use .agents/skills/siwc-kit/SKILL.md when changing sign-in, account management,
model discovery or AI requests. The package and skill are bundled with this app.

App identity lives in app.config.json. Keep appId stable after distribution;
changing it changes the credential directory and installation identity.
Keep appName consistent across installations of the same app.

The renderer calls window.siwc.run(). Electron main owns the SDK instance,
credentials and API traffic. Extend electron/bridge.ts, commands.ts, preload.ts,
and main.ts together when adding a new operation. Validate inputs and sender.

Run npm run build to typecheck and build both processes. Test actual OAuth and
a completed request manually before claiming account entitlement or release readiness.
