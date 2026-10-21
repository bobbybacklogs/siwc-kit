# Install and integrate

For a new Electron app, run the kit's create-siwc-app generator. It copies the
starter, agent instructions, license, notices and a built package archive into a
new directory. It refuses existing destinations and never installs dependencies.

From the kit checkout:

```sh
npm ci
npm run build
node bin/create.mjs ../my-app --app-id my-app --app-name "My App"
cd ../my-app
npm install
npm start
```

For an existing app, run npm pack in the kit checkout, copy the resulting archive
to the app's vendor directory and run npm install ./vendor/cass-siwc-kit-0.2.0.tgz.
Copy this entire skill directory to the app's .agents/skills/siwc-kit and add a
pointer in its AGENTS.md without replacing unrelated instructions.

```ts
import { createLocalChatGPT } from '@cass/siwc-kit';
import { createElectronEncryption } from '@cass/siwc-kit/electron';
// In Electron main, after await app.whenReady():
const chatgpt = createLocalChatGPT({
  appId: 'my-app',
  appName: 'My App',
  storageDir: join(app.getPath('userData'), 'chatgpt'),
  credentialEncryption: createElectronEncryption(safeStorage, () => app.isReady()),
  openBrowser: (url) => shell.openExternal(url),
});
await chatgpt.signIn(); // Explicit user action; opens the system browser.
const session = await chatgpt.getSession();
if (!session.sharing) throw new Error('ChatGPT plan usage is not enabled.');
const models = await chatgpt.listModels();
const model = models[0];
if (!model) throw new Error('No models are available for this account.');
const result = await chatgpt.streamResponse({
  model: model.slug,
  input: 'Hello!',
  instructions: 'Be concise.',
  signal: controller.signal, // Caller-owned AbortController.
  onDelta: (text) => { /* Deliver provisional text over a narrow IPC event. */ },
});
// Only now is this request completed successfully.
console.log(result.text); // Example only; avoid logging user content in production.
```

Other local Node runtimes must provide CredentialEncryption backed by their OS
secret store and a browser opener. Importing /electron does not load Electron;
the adapter accepts a structural safeStorage interface. Linux basic_text is refused.

The React exports are UI-only:

```tsx
import { ChatGPTConnectionCard } from '@cass/siwc-kit/react';
import '@cass/siwc-kit/styles.css';
```

Do not import the core runtime into renderer bundles. Use the generated starter's
electron/bridge.ts for the safe state/command contract. Session and profile types
contain no credentials. Do not extend them with internal stored-state types.

# Validate

Kit checkout: npm test, npm run vendor:check, npm run test:starter. The last
command generates and installs a disposable app and builds it from the archive.
It runs dependency install scripts but makes no OAuth or inference requests.

Generated app: npm run build. Then launch the desktop app and verify sign-in,
permission-disabled behavior, account switching, model discovery, a completed
request, restart persistence, cancellation and sign-out. OS encryption must be
checked on each supported platform, including denied access. Do not read other
apps' credential stores or perform sign-in as part of unattended tests.

# Source of truth

- https://developers.openai.com/siwc/token-sharing-open-source
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- https://developers.openai.com/siwc/token-sharing-open-source/errors-and-recovery
- https://github.com/openai/sign-in-with-chatgpt-devkit

The pinned source record is vendor/UPSTREAM.json inside the installed package.
Read the current official documentation before adding capabilities beyond the
runtime's existing text-message API. Do not invent support based on API-key mode.
