import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createLocalChatGPT } from '../dist/index.js';
import { createElectronEncryption } from '../dist/electron.js';

test('wrapper sends a stable host ID and dynamic registration using an available loopback port', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'siwc-wrapper-'));
  const urls = [];
  const encryption = { id: 'synthetic-test', isAvailable: () => true,
    encrypt: (s) => Buffer.from(s), decrypt: (b) => Buffer.from(b).toString() };
  try {
    for (let n = 0; n < 2; n++) {
      const controller = new AbortController();
      const chatgpt = createLocalChatGPT({ appName: 'Wrapper Test', appId: 'wrapper-test',
        storageDir: directory, credentialEncryption: encryption,
        openBrowser: (value) => { urls.push(new URL(value)); controller.abort(); } });
      await assert.rejects(chatgpt.signIn({ signal: controller.signal }), { code: 'cancelled' });
    }
    const saved = JSON.parse(await readFile(join(directory, 'chatgpt-host.json'), 'utf8'));
    for (const url of urls) {
      assert.equal(url.searchParams.get('ext_agent_host_id'), saved.id);
      assert.equal(url.searchParams.get('client_id'), 'dynamic_agent_client');
      assert.equal(url.searchParams.get('agent_name_hint'), 'Wrapper Test');
      const callback = new URL(url.searchParams.get('redirect_uri'));
      assert.equal(callback.hostname, '127.0.0.1');
      assert.ok(Number(callback.port) > 0);
    }
    assert.equal(urls.length, 2);
    assert.notEqual(urls[0].searchParams.get('state'), urls[1].searchParams.get('state'));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('Electron adapter refuses unavailable and Linux plaintext backends', () => {
  let calls = 0;
  const storage = { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'basic_text',
    encryptString: (s) => { calls++; return Buffer.from(s); }, decryptString: (b) => b.toString() };
  for (const adapter of [createElectronEncryption(storage, () => false, 'darwin'),
    createElectronEncryption(storage, () => true, 'linux'),
    createElectronEncryption({ ...storage, isEncryptionAvailable: () => false }, () => true, 'darwin')]) {
    assert.equal(adapter.isAvailable(), false);
    assert.throws(() => adapter.encrypt('synthetic'), /unavailable/);
    assert.throws(() => adapter.decrypt(Buffer.from('synthetic')), /unavailable/);
  }
  assert.equal(calls, 0);
  const allowed = createElectronEncryption({ ...storage, getSelectedStorageBackend: () => 'gnome_libsecret' }, () => true, 'linux');
  assert.equal(allowed.isAvailable(), true);
  assert.equal(allowed.decrypt(allowed.encrypt('synthetic')), 'synthetic');
});
