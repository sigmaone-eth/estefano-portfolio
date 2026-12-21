// Copies only the public site into dist/ for Cloudflare Pages.
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const files = ['index.html','styles.css','pieces.js','loops.js','site.js','main.js','_headers','admin','assets','vendor'];
await rm(dist, { recursive: true, force: true });
await mkdir(dist);
for (const f of files) await cp(fileURLToPath(new URL(f, root)), fileURLToPath(new URL(f, dist)), { recursive: true });
console.log('build: dist/ ready');
