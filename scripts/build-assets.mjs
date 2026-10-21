import { cp, copyFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('vendor/react/dist/', root);
await mkdir(output, { recursive: true });
for (const name of ['styles.css', 'tokens.css']) {
  await copyFile(new URL(`vendor/react/src/${name}`, root), new URL(name, output));
}
await cp(new URL('vendor/assets/', root), new URL('assets/', output), { recursive: true });
for (const target of ['vendor/local/dist/', 'vendor/react/dist/']) {
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    await copyFile(new URL(`vendor/${name}`, root), new URL(`${target}${name}`, root));
  }
}
