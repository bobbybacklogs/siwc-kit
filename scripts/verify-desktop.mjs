import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { _electron } from 'playwright';

/** Run only against the disposable app created by verify-starter.mjs. No OAuth. */
export async function verifyDesktop(appDirectory) {
  const executablePath = execFileSync(process.execPath, ['-p', "require('electron')"], {
    cwd: appDirectory, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  }).trim().split('\n').at(-1);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const desktop = await _electron.launch({ executablePath, args: [appDirectory], env, timeout: 30_000 });
  try {
    const page = await desktop.firstWindow({ timeout: 20_000 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Send request', exact: true }).isDisabled(), true);
    const reply = await page.evaluate(() => window.siwc.run({ action: 'state' }));
    assert.equal(reply.ok, true);
    assert.equal(reply.state.session.status, 'disconnected');
    assert.equal(reply.state.session.sharing, false);
    assert.deepEqual(reply.state.models, []);
    assert.ok(!JSON.stringify(reply).includes('accessToken'));
    const invalid = await page.evaluate(() => window.siwc.run({ action: 'fetch', url: 'https://example.com' }));
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error.code, 'invalid_request');
    const ask = await page.evaluate(() => window.siwc.run({ action: 'ask', model: 'unlisted', input: 'synthetic' }));
    assert.equal(ask.ok, false);
    assert.equal(ask.error.code, 'invalid_request');
    await page.screenshot({ path: join(appDirectory, 'desktop-check.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log('Electron window, preload, disconnected state and command validation passed.');
  } finally { await desktop.close(); }
}
