import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const anak = [
  spawn(process.execPath, [resolve(ROOT, 'scripts/dev-proxy.mjs')], { cwd: ROOT, stdio: 'inherit' }),
  spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js')], { cwd: ROOT, stdio: 'inherit' }),
];

let menghentikan = false;
function hentikan(kode = 0) {
  if (menghentikan) return;
  menghentikan = true;
  for (const p of anak) if (!p.killed) p.kill();
  process.exit(kode);
}

for (const p of anak) {
  p.on('exit', (kode) => {
    if (!menghentikan) hentikan(kode || 0);
  });
}

process.on('SIGINT', () => hentikan(0));
process.on('SIGTERM', () => hentikan(0));
