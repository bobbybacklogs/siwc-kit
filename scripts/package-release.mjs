import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const output = join(root, 'artifacts');
const python = process.env.PYTHON ?? 'python3';
await mkdir(output, { recursive: true });
const packed = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', output], {
  cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
}));
const entry = Array.isArray(packed) ? packed[0] : Object.values(packed)[0];
if (!entry?.filename) throw new Error('npm did not return an archive.');
execFileSync(python, ['-m', 'build', 'python', '--outdir', output], { cwd: root, stdio: 'inherit' });
const files = [entry.filename, `siwc_kit-${pkg.version}-py3-none-any.whl`, `siwc_kit-${pkg.version}.tar.gz`];
const temp = await mkdtemp(join(tmpdir(), 'siwc-release-'));
try {
  for (const template of ['electron', 'python']) {
    const name = `siwc-${template}-starter`;
    const target = join(temp, name);
    execFileSync(process.execPath, [join(root, 'bin/create.mjs'), target, '--template', template,
      '--app-id', name, '--app-name', template === 'python' ? 'SIWC Python Starter' : 'SIWC Starter'], { cwd: root, stdio: 'inherit' });
    const archive = `${name}-${pkg.version}.zip`;
    execFileSync(python, ['-m', 'zipfile', '-c', join(output, archive), target], { stdio: 'inherit' });
    files.push(archive);
  }
} finally { await rm(temp, { recursive: true, force: true }); }
const checksums = [];
for (const file of files) {
  checksums.push(`${createHash('sha256').update(await readFile(join(output, file))).digest('hex')}  ${file}`);
}
await writeFile(join(output, 'SHA256SUMS'), checksums.join('\n') + '\n');
console.log(`Built ${files.length} release assets and SHA256SUMS in ${output}.`);
