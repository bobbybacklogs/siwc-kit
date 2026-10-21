import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const base = new URL('../vendor/', import.meta.url);
const upstream = JSON.parse(await readFile(new URL('UPSTREAM.json', base), 'utf8'));
for (const [path, expected] of Object.entries(upstream.files)) {
  const actual = createHash('sha256').update(await readFile(new URL(path, base))).digest('hex');
  if (actual !== expected) throw new Error(`Vendored file changed: ${path}`);
}
console.log(`Verified ${Object.keys(upstream.files).length} unchanged upstream files at ${upstream.commit}.`);
