import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'siwc-python-standalone-'));
try {
  const app = join(temp, 'app');
  execFileSync(process.execPath, [join(root, 'bin/create.mjs'), app, '--template', 'python', '--app-id', 'python-standalone-check'], { stdio: 'inherit' });
  execFileSync(process.env.PYTHON ?? 'python3', ['-m', 'venv', join(temp, 'venv')], { stdio: 'inherit' });
  const python = join(temp, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  execFileSync(python, ['-m', 'pip', 'install', '-q', '-r', 'requirements.txt'], { cwd: app, stdio: 'inherit' });
  execFileSync(python, ['-m', 'siwc_kit', 'setup-runtime', '--kit', 'vendor/siwc-kit.tgz', '--directory', '.runtime'], { cwd: app, stdio: 'inherit' });
  const status = execFileSync(python, ['main.py', '--status'], { cwd: app, encoding: 'utf8' });
  if (!status.includes('Connection: disconnected; ChatGPT plan usage: False')) throw new Error('Unexpected Python status.');
  await readFile(join(app, '.agents/skills/siwc-kit/references/python.md'));
  // A second generation uses only the installed npm archive, including Python source.
  execFileSync(process.execPath, [join(app, '.runtime/node_modules/@cass/siwc-kit/bin/create.mjs'), join(temp, 'second'), '--template', 'python'], { stdio: 'inherit' });
  await readFile(join(temp, 'second/vendor/siwc-python/src/siwc_kit/client.py'));
  console.log('Standalone Python package install, Node runtime setup, no-auth status and packaged generator passed.');
} finally { await rm(temp, { recursive: true, force: true }); }
