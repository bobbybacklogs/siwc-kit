import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'siwc-standalone-'));
try {
  execFileSync(process.execPath, [join(root, 'bin/create.mjs'), join(temp, 'app'), '--app-id', `siwc-check-${randomUUID()}`, '--app-name', 'Standalone Check'], { stdio: 'inherit' });
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: join(temp, 'app'), stdio: 'inherit' });
  execFileSync('npm', ['run', 'build'], { cwd: join(temp, 'app'), stdio: 'inherit' });
  const sdk = join(temp, 'app/node_modules/@cass/siwc-kit');
  for (const name of ['LICENSE', 'vendor/LICENSE', 'vendor/UPSTREAM.json', 'dist/index.js', 'vendor/local/dist/index.js', 'vendor/react/dist/styles.css', 'vendor/react/dist/assets/brand/chatgpt-card-24.svg']) {
    await readFile(join(sdk, name));
  }
  console.log('Standalone starter installed and built successfully from its bundled archive.');
  // Exercise the generator shipped in the installed archive, not just this checkout.
  execFileSync(process.execPath, [join(sdk, 'bin/create.mjs'), join(temp, 'second-generation')], { stdio: 'inherit' });
  await readFile(join(temp, 'second-generation/.gitignore'));
  await readFile(join(temp, 'second-generation/.agents/skills/siwc-kit/SKILL.md'));
  if (process.argv.includes('--desktop')) {
    const { verifyDesktop } = await import('./verify-desktop.mjs');
    await verifyDesktop(join(temp, 'app'));
  }
} finally { await rm(temp, { recursive: true, force: true }); }
