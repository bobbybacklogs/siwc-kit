import { app, BrowserWindow, ipcMain, safeStorage, shell } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import config from '../app.config.json';
import { isTrustedSender, parseCommand } from './commands';
import type { Reply, State } from './bridge';

app.setName(config.appName);
// Explicit, stable app-specific path: keep credentials across app-name changes.
app.setPath('userData', join(app.getPath('appData'), config.appId));
let window: BrowserWindow | undefined;
let request: AbortController | undefined;
let cancelLogin: (() => void) | undefined;
const appURL = pathToFileURL(join(__dirname, '../dist/index.html')).href;

async function start() {
  await app.whenReady();
  const { createLocalChatGPT, CHATGPT_USAGE_URL, ChatGPTError } = await import('@cass/siwc-kit');
  const { createElectronEncryption } = await import('@cass/siwc-kit/electron');
  const chatgpt = createLocalChatGPT({
    ...config,
    storageDir: join(app.getPath('userData'), 'chatgpt'),
    credentialEncryption: createElectronEncryption(safeStorage, () => app.isReady()),
    openBrowser: (url) => shell.openExternal(url),
  });
  cancelLogin = () => chatgpt.cancelSignIn();
  let models: State['models'] = [];
  let accountAction = false;
  chatgpt.subscribe((session) => {
    if (!session.sharing || session.status !== 'connected') models = [];
  });
  const state = async (): Promise<State> => ({
    appName: config.appName, session: await chatgpt.getSession(),
    profiles: await chatgpt.listProfiles(), models,
  });

  ipcMain.handle('siwc:run', async (event, raw: unknown): Promise<Reply> => {
    if (!isTrustedSender({
      isMainWindow: Boolean(window && event.sender === window.webContents),
      isMainFrame: Boolean(event.senderFrame && event.senderFrame === event.sender.mainFrame),
      url: event.senderFrame?.url ?? '',
    }, appURL)) return { ok: false, error: { code: 'untrusted_sender', message: 'This window cannot use the local runtime.', retryable: false } };
    let command;
    try { command = parseCommand(raw); }
    catch { return { ok: false, error: { code: 'invalid_request', message: 'Invalid app command.', retryable: false } }; }
    try {
      if (command.action === 'cancel') { request?.abort(); return { ok: true }; }
      if (command.action === 'cancelSignIn') { chatgpt.cancelSignIn(); return { ok: true }; }
      if (command.action === 'usage') { await shell.openExternal(CHATGPT_USAGE_URL); return { ok: true }; }
      if (command.action === 'state') return { ok: true, state: await state() };
      if (accountAction || request) throw new ChatGPTError('connection_busy', 'Finish or cancel the current action first.');
      accountAction = true;
      try {
        switch (command.action) {
          case 'signIn': await chatgpt.signIn(); break;
          case 'addAccount': await chatgpt.signIn({ newProfile: true }); break;
          case 'enableSharing': await chatgpt.signIn({ reconsent: true }); break;
          case 'reconnect': await chatgpt.signIn({ profileId: command.profileId }); break;
          case 'select': models = []; await chatgpt.selectProfile(command.profileId); break;
          case 'disconnect': models = []; await chatgpt.disconnect(); break;
          case 'models': models = []; models = await chatgpt.listModels(); break;
          case 'ask': {
            if (!models.some((m) => m.slug === command.model)) throw new ChatGPTError('invalid_request', 'Choose a model from the current account.');
            request = new AbortController();
            try {
              const result = await chatgpt.streamResponse({ model: command.model, input: command.input,
                instructions: 'You are a helpful assistant.', signal: request.signal });
              return { ok: true, text: result.text, state: await state() };
            } finally { request = undefined; }
          }
        }
        if (command.action !== 'models') {
          models = [];
          if ((await chatgpt.getSession()).sharing) models = await chatgpt.listModels();
        }
        return { ok: true, state: await state() };
      } finally { accountAction = false; }
    } catch (error) {
      return { ok: false, error: error instanceof ChatGPTError ? error.toJSON() : {
        code: 'runtime_error', message: 'The local runtime could not complete the action. Check OS credential storage and try again.', retryable: false,
      } };
    }
  });

  const createWindow = async () => {
    window = new BrowserWindow({
      width: 920, height: 860, minWidth: 620, minHeight: 640,
      title: config.appName, backgroundColor: '#f6f5f1',
      webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    window.webContents.session.setPermissionCheckHandler(() => false);
    window.on('closed', () => { request?.abort(); chatgpt.cancelSignIn(); window = undefined; });
    await window.loadURL(appURL);
  };
  await createWindow();
  app.on('activate', () => { if (!window) void createWindow(); });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { window?.show(); window?.focus(); });
  void start().catch(() => { console.error('Could not start the local ChatGPT app.'); app.quit(); });
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { request?.abort(); cancelLogin?.(); });
