#!/usr/bin/env node
// Private stdio bridge. Stdout is protocol traffic, including encrypted-storage RPC.
import { createInterface } from 'node:readline';
import { createLocalChatGPT, ChatGPTError } from '../dist/index.js';

let client;
let busy = false;
let request;
let counter = 0;
const pending = new Map();
const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');
const storage = (operation, value) => new Promise((resolve, reject) => {
  const id = `storage-${++counter}`;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error('Credential provider timed out.')); }, 60_000);
  pending.set(id, { resolve, reject, timer });
  send({ type: 'storage', id, operation, ...(value !== undefined ? { value } : {}) });
});
const text = (v, name, max = 200) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new ChatGPTError('invalid_request', `Invalid ${name}.`);
  return v;
};

async function handle(message) {
  if (message.type === 'storage_result') {
    const item = pending.get(message.id);
    if (!item) return;
    pending.delete(message.id); clearTimeout(item.timer);
    if (message.ok) item.resolve(message.value);
    else item.reject(new Error('OS credential storage is unavailable.'));
    return;
  }
  if (message.type !== 'command' || typeof message.id !== 'string') return;
  const { id, method, params = {} } = message;
  try {
    if (method === 'init') {
      if (client) throw new ChatGPTError('invalid_config', 'Runtime is already initialized.');
      if (!params || typeof params !== 'object') throw new ChatGPTError('invalid_config', 'Configuration is required.');
      client = createLocalChatGPT({
        appId: text(params.appId, 'app ID', 100), appName: text(params.appName, 'app name', 120),
        storageDir: text(params.storageDir, 'storage directory', 4096),
        credentialEncryption: {
          id: text(params.encryptionId, 'encryption provider ID'),
          isAvailable: async () => (await storage('available')) === true,
          encrypt: async (value) => Buffer.from(await storage('encrypt', value), 'base64'),
          decrypt: async (value) => text(await storage('decrypt', Buffer.from(value).toString('base64')), 'decrypted state', 32 * 1024 * 1024),
        },
      });
      send({ type: 'result', id, ok: true, value: { protocol: 1 } }); return;
    }
    if (!client) throw new ChatGPTError('invalid_config', 'Initialize the runtime first.');
    if (method === 'cancel') { request?.abort(); client.cancelSignIn(); send({ type: 'result', id, ok: true, value: null }); return; }
    if (busy) throw new ChatGPTError('connection_busy', 'Finish or cancel the current operation first.');
    busy = true;
    let value;
    try {
      switch (method) {
        case 'get_session': value = await client.getSession(); break;
        case 'list_profiles': value = await client.listProfiles(); break;
        case 'select_profile': value = await client.selectProfile(text(params.profileId, 'profile ID')); break;
        case 'sign_in': {
          for (const flag of ['newProfile', 'reconsent']) if (params[flag] !== undefined && typeof params[flag] !== 'boolean') throw new ChatGPTError('invalid_request', `Invalid ${flag}.`);
          value = await client.signIn({
            ...(params.newProfile !== undefined ? { newProfile: params.newProfile } : {}),
            ...(params.reconsent !== undefined ? { reconsent: params.reconsent } : {}),
            ...(params.profileId !== undefined ? { profileId: text(params.profileId, 'profile ID') } : {}),
            ...(params.label !== undefined ? { label: text(params.label, 'label', 100) } : {}),
          }); break;
        }
        case 'disconnect': await client.disconnect(); value = null; break;
        case 'list_models': value = await client.listModels(); break;
        case 'stream_response': {
          request = new AbortController();
          if (typeof params.input !== 'string' && !Array.isArray(params.input)) throw new ChatGPTError('invalid_request', 'Use text or an array of messages.');
          value = await client.streamResponse({ model: text(params.model, 'model'), input: params.input,
            ...(params.instructions !== undefined ? { instructions: text(params.instructions, 'instructions', 100_000) } : {}),
            signal: request.signal, onDelta: (delta) => send({ type: 'delta', id, value: delta }),
          }); break;
        }
        default: throw new ChatGPTError('invalid_request', 'Unknown runtime operation.');
      }
    } finally { busy = false; request = undefined; }
    send({ type: 'result', id, ok: true, value });
  } catch (error) {
    send({ type: 'result', id, ok: false, error: error instanceof ChatGPTError ? error.toJSON() : {
      code: 'runtime_error', message: 'The local runtime could not complete the operation.', retryable: false,
    } });
  }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', (line) => {
  try {
    const message = JSON.parse(line);
    if (message && typeof message === 'object' && !Array.isArray(message)) void handle(message);
  } catch { /* Never echo malformed or potentially secret input. */ }
});
lines.on('close', () => {
  request?.abort(); client?.cancelSignIn();
  for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('Bridge closed.')); }
  pending.clear();
  process.exit(0);
});
