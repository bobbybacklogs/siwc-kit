#!/usr/bin/env node
import { cp, copyFile, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.includes('--help') || args.length === 0) {
  console.log('Usage: create-siwc-app <new-directory> [--template electron|python] [--app-id my-app] [--app-name "My App"]\nCreates a standalone app with a bundled, local copy of the kit. Does not install dependencies.');
  process.exit(args.includes('--help') ? 0 : 1);
}
let stage;
let archiveDir;
try {
  const requested = resolve(args.shift());
  const parent = await realpath(dirname(requested));
  const destination = join(parent, requested.split(sep).at(-1));
  const inside = relative(await realpath(root), destination);
  if (!inside || (!inside.startsWith(`..${sep}`) && inside !== '..' && !isAbsolute(inside))) {
    throw new Error('Choose a destination outside the kit directory.');
  }
  const config = { appId: 'my-siwc-app', appName: 'My ChatGPT App' };
  let template = 'electron';
  while (args.length) {
    const flag = args.shift();
    const value = args.shift();
    if (!value || !['--app-id', '--app-name', '--template'].includes(flag)) throw new Error('Unknown option or missing value. Run with --help.');
    if (flag === '--template') template = value;
    else config[flag === '--app-id' ? 'appId' : 'appName'] = value;
  }
  if (!['electron', 'python'].includes(template)) throw new Error('Choose the electron or python template.');
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(config.appId)) throw new Error('app-id must use lowercase letters, digits and hyphens (1–80 characters).');
  if (!config.appName.trim() || config.appName.length > 120 || /[\u0000-\u001f]/.test(config.appName)) throw new Error('Provide a short, readable app-name.');
  // Reserve atomically: never merge with or overwrite an existing project.
  await mkdir(destination);
  stage = destination;
  await cp(join(root, 'templates', template), stage, { recursive: true });
  // npm omits .gitignore files from archives; keep a named template and restore it.
  await rename(join(stage, 'gitignore'), join(stage, '.gitignore'));
  if (template === 'electron') {
    const pkg = JSON.parse(await readFile(join(stage, 'package.json'), 'utf8'));
    pkg.name = config.appId;
    await writeFile(join(stage, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  }
  await writeFile(join(stage, 'app.config.json'), JSON.stringify(config, null, 2) + '\n');
  await cp(join(root, 'skills/siwc-kit'), join(stage, '.agents/skills/siwc-kit'), { recursive: true });
  await cp(join(root, 'LICENSE'), join(stage, 'LICENSE'));
  await cp(join(root, 'THIRD_PARTY_NOTICES.md'), join(stage, 'THIRD_PARTY_NOTICES.md'));
  await mkdir(join(stage, 'vendor'));
  if (template === 'python') {
    const output = join(stage, 'vendor/siwc-python');
    await mkdir(output);
    for (const name of ['src', 'pyproject.toml', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
      await cp(join(root, 'python', name), join(output, name), {
        recursive: true, filter: (path) => !path.includes('__pycache__') && !path.includes('.egg-info'),
      });
    }
  }
  archiveDir = await mkdtemp(join(tmpdir(), 'siwc-kit-pack-'));
  // Build explicitly before invoking the generator. Never run package lifecycle scripts here.
  await readFile(join(root, 'dist/index.js'));
  const packed = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', archiveDir], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }));
  // npm 12 returns a name-keyed object; earlier npm versions return an array.
  const entry = Array.isArray(packed) ? packed[0] : Object.values(packed)[0];
  if (!entry?.filename) throw new Error('npm pack did not return an archive.');
  await copyFile(join(archiveDir, entry.filename), join(stage, 'vendor/siwc-kit.tgz'));
  stage = undefined;
  const quoted = "'" + destination.replaceAll("'", "'\\''") + "'";
  const next = template === 'electron' ? '  npm install\n  npm start' :
    '  python3 -m venv .venv\n  source .venv/bin/activate\n  python -m pip install -r requirements.txt\n  python -m siwc_kit setup-runtime --kit vendor/siwc-kit.tgz --directory .runtime\n  python main.py --status';
  console.log(`Created ${destination}\n\nNext:\n  cd ${quoted}\n${next}\n\nAgent skill: .agents/skills/siwc-kit/SKILL.md`);
} catch (error) {
  console.error(`Could not create app: ${error instanceof Error ? error.message : 'Unknown error'}`);
  process.exitCode = 1;
} finally {
  if (stage) await rm(stage, { recursive: true, force: true });
  if (archiveDir) await rm(archiveDir, { recursive: true, force: true });
}
