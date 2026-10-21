# SIWC Kit

A TypeScript kit for adding ChatGPT sign-in and ChatGPT plan usage to local apps.
It combines a pinned OpenAI DevKit runtime, React components, a small configuration
wrapper, Electron and Python starters, a project generator and a portable agent skill.

**Repository:** [bobbybacklogs/siwc-kit](https://github.com/bobbybacklogs/siwc-kit).
Download npm/Python packages and standalone starter ZIPs from
[Releases](https://github.com/bobbybacklogs/siwc-kit/releases).

```sh
git clone https://github.com/bobbybacklogs/siwc-kit.git
cd siwc-kit
```

Node.js **22.12+** and npm are required. The first starter targets Electron with
React. The core runtime works in other trusted local Node processes when supplied
with OS-backed credential encryption. This package is **local and unpublished**;
`@cass/siwc-kit` is its package name, not an available registry install command.

## Start a new app

From this kit directory:

```sh
npm ci
npm run build
node bin/create.mjs ../my-app --app-id my-app --app-name "My App"
cd ../my-app
npm install
npm start
```

The generator creates a new directory; it refuses to overwrite existing files.
It bundles a built `vendor/siwc-kit.tgz`, so the new project has no dependency on
this checkout or unpublished upstream workspace packages. Keep that archive in
the generated project's source control. The generator does not install packages
or open sign-in. Its parent destination directory must already exist.

In the app, choose **Continue with ChatGPT**, complete browser sign-in, choose an
available model, and send a request. Use account controls to add/switch accounts,
enable plan permission, disconnect, cancel sign-in or manage usage. Requests
stream inside the runtime; the starter displays text after successful completion.
It does not persist prompt history or results.

Customize `app.config.json`. Keep `appId` stable after release and keep the app's
name consistent across installations. Build with `npm run build`; start with
`npm start`. A browser-only preview cannot use the Electron bridge.

## Use in an existing app

```sh
# In the kit checkout:
npm pack
# Copy cass-siwc-kit-0.2.0.tgz into your app's vendor/ directory.
# In your app:
npm install ./vendor/cass-siwc-kit-0.2.0.tgz
```

After Electron is ready, in the main process:

```ts
import { app, safeStorage, shell } from 'electron';
import { join } from 'node:path';
import { createLocalChatGPT } from '@cass/siwc-kit';
import { createElectronEncryption } from '@cass/siwc-kit/electron';

await app.whenReady();
const chatgpt = createLocalChatGPT({
  appId: 'my-app',
  appName: 'My App',
  storageDir: join(app.getPath('userData'), 'chatgpt'),
  credentialEncryption: createElectronEncryption(safeStorage, () => app.isReady()),
  openBrowser: (url) => shell.openExternal(url),
});
// From the user's connect action:
const session = await chatgpt.signIn();
if (session.sharing) {
  const [model] = await chatgpt.listModels();
  if (!model) throw new Error('No models available.');
  const result = await chatgpt.streamResponse({
    model: model.slug,
    input: 'Hello!',
    instructions: 'Be concise.',
  });
  // Deliver result.text to your app's UI.
}
```

`redirectPort` defaults to `0` (available loopback port), and host-ID sending is
always enabled. The DevKit handles issued client IDs, PKCE, state, nonce, identity
validation, encrypted sessions, refresh rotation and stream completion.

Public methods remain the DevKit's `signIn`, `cancelSignIn`, `getSession`,
`listProfiles`, `selectProfile`, `subscribe`, `disconnect`, `listModels` and
`streamResponse`. V1 accepts text messages and optional instructions; this is
not an unrestricted replacement for every API-key Responses capability.

React UI is available from `@cass/siwc-kit/react`; import
`@cass/siwc-kit/styles.css` once. The core has no React or Electron runtime
dependency. Tokens and OS encryption stay in the trusted local process. The
starter uses isolated, sandboxed renderer processes and a validated IPC bridge.

## Python layer

Generate a standalone Python app with the same runtime and agent skill:

```sh
node bin/create.mjs ../my-python-app --template python --app-id my-python-app --app-name "My Python App"
```

The Python package exposes typed `ChatGPT`, `Session`, `Model`, `Profile` and
`Response` objects, snake_case methods, streaming callbacks, cancellation and
structured errors. It uses a private Node child, with Python handling OS-keyring
credential encryption. Python 3.10+, Node 22.12+ and npm are required.
See [python/README.md](python/README.md) for setup and API examples. This is a
wrapper around the shared runtime; OAuth and refresh behavior stay in one place.
The Python and Electron credential formats are separate.

## Stop explaining it to agents

Every generated app includes `AGENTS.md` and
`.agents/skills/siwc-kit/SKILL.md`, with an integration reference. Your next prompt:

> Add ChatGPT plan support using the bundled SIWC Kit skill. Reuse its runtime
> and components, and adapt the request handler to this app's feature.

For an existing project, copy `skills/siwc-kit/` into
`.agents/skills/siwc-kit/` and add a pointer in its existing `AGENTS.md`. Agents
that do not discover repo skills can read that file directly. Nothing is
installed globally by this kit.

## Check it

```sh
npm test                 # Upstream regressions + kit/generator tests; synthetic credentials
npm run vendor:check     # Verify unchanged upstream source hashes
npm run test:starter     # Generate, install and build a disposable standalone app
npm run test:desktop     # Also launch Electron and check the actual preload bridge
npm run test:python      # In a venv with the Python package installed
npm run test:python-starter # Generate/install Python + Node in a clean environment
```

See [docs/verification.md](docs/verification.md) for what automated checks prove
and the remaining interactive checks. Live sign-in and model access require the
user's own OAuth authorization; the kit does not import Codex credentials.

## Source and license

Vendored from [OpenAI's DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit)
at `0a36fefeb913055c8c7a1a29b63d82b96b2e841a` on October 21, 2026.
`vendor/UPSTREAM.json` records source hashes. Runtime and React source files are
unchanged. Package builds copy styles, assets and notices into distribution folders.
See [docs/upstream.md](docs/upstream.md) for reuse and upgrade details.

This distribution uses the **Sign-in with ChatGPT DevKit Noncommercial License
v1.0** in [LICENSE](LICENSE), including kit additions. It is not MIT/Apache or
an unrestricted open-source license. Third-party dependencies/fonts retain
their own licenses; bundled OpenAI marks remain subject to OpenAI's brand terms.
The retained upstream notice inventory is a snapshot, not a complete inventory
for a future packaged desktop binary or newly resolved dependencies.

Official references: [overview](https://developers.openai.com/siwc/token-sharing-open-source),
[cookbook](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt),
[preview limits](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations).

## Build release downloads

In a Python virtual environment, install the package and build frontend:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install ./python build
npm ci
npm run package:release
```

This writes the npm archive, Python wheel/source distribution, both starter ZIPs,
and SHA256SUMS into ignored artifacts/. It does not upload or publish anything.
Set PYTHON to a Python executable if not using the active virtual environment.
