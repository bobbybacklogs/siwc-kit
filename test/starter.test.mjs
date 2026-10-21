import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { transform } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const commandSource = await readFile(new URL('../templates/electron/electron/commands.ts', import.meta.url), 'utf8');
const compiled = (await transform(commandSource, { loader: 'ts', format: 'esm' })).code;
const { parseCommand, isTrustedSender } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('IPC validates commands, strips unknown fields, and requires the exact main frame', () => {
  for (const v of [null, [], 'ask', { action: 'fetch', url: 'https://example.com' }, { action: 'ask', model: 2, input: 'hello' },
    { action: 'ask', model: 'a', input: 'x'.repeat(32001) }, { action: 'select', profileId: '' }]) assert.throws(() => parseCommand(v));
  assert.deepEqual(parseCommand({ action: 'ask', input: 'hello', model: 'visible-model', token: 'synthetic', temperature: 2 }),
    { action: 'ask', input: 'hello', model: 'visible-model' });
  const url = 'file:///app/dist/index.html';
  assert.equal(isTrustedSender({ isMainWindow: true, isMainFrame: true, url }, url), true);
  for (const sender of [{ isMainWindow: false, isMainFrame: true, url }, { isMainWindow: true, isMainFrame: false, url },
    { isMainWindow: true, isMainFrame: true, url: url + '?other' }]) assert.equal(isTrustedSender(sender, url), false);
});

test('generator bundles a standalone kit, identity and agent instructions, and preserves existing files', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'siwc-generator-'));
  const target = join(temp, 'new app');
  const cli = join(root, 'bin/create.mjs');
  try {
    execFileSync(process.execPath, [cli, target, '--app-id', 'new-app', '--app-name', 'App "quoted"'], { stdio: 'pipe' });
    assert.deepEqual(JSON.parse(await readFile(join(target, 'app.config.json'), 'utf8')), { appId: 'new-app', appName: 'App "quoted"' });
    const pkg = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'new-app');
    assert.equal(pkg.dependencies['@cass/siwc-kit'], 'file:vendor/siwc-kit.tgz');
    await readFile(join(target, '.agents/skills/siwc-kit/references/integration.md'));
    assert.match(await readFile(join(target, '.gitignore'), 'utf8'), /node_modules/);
    assert.match(await readFile(join(target, 'LICENSE'), 'utf8'), /NONCOMMERCIAL LICENSE/);
    const archive = execFileSync('tar', ['-tzf', join(target, 'vendor/siwc-kit.tgz')], { encoding: 'utf8' });
    for (const path of ['package/dist/index.js', 'package/vendor/local/dist/index.js', 'package/vendor/react/dist/assets/brand/chatgpt-card-24.svg',
      'package/vendor/LICENSE', 'package/vendor/UPSTREAM.json', 'package/skills/siwc-kit/SKILL.md', 'package/templates/electron/gitignore']) assert.ok(archive.includes(path), path);
    await writeFile(join(target, 'keep.txt'), 'keep this');
    const again = spawnSync(process.execPath, [cli, target], { encoding: 'utf8' });
    assert.equal(again.status, 1);
    assert.equal(await readFile(join(target, 'keep.txt'), 'utf8'), 'keep this');
    const invalid = spawnSync(process.execPath, [cli, join(temp, 'bad'), '--app-id', '../../bad'], { encoding: 'utf8' });
    assert.equal(invalid.status, 1);
    const nested = spawnSync(process.execPath, [cli, join(root, 'no-create-test')], { encoding: 'utf8' });
    assert.equal(nested.status, 1);
    assert.match(nested.stderr, /outside the kit/);
  } finally { await rm(temp, { recursive: true, force: true }); }
});
