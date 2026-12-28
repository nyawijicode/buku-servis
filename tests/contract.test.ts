import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');

function semuaFile(dir: string, akhiran: string): string[] {
  const hasil: string[] = [];
  for (const entri of readdirSync(dir)) {
    const penuh = join(dir, entri);
    if (statSync(penuh).isDirectory()) hasil.push(...semuaFile(penuh, akhiran));
    else if (penuh.endsWith(akhiran)) hasil.push(penuh);
  }
  return hasil;
}

const sumberFrontend = semuaFile(join(ROOT, 'src'), '.ts')
  .concat(semuaFile(join(ROOT, 'src'), '.tsx'))
  .map((path) => ({ path, isi: readFileSync(path, 'utf8') }));

describe('kontrak frontend ↔ backend', () => {
  it('semua aksi di src/lib/api.ts punya handler di Code.gs', () => {
    const api = readFileSync(join(ROOT, 'src/lib/api.ts'), 'utf8');
    const kode = readFileSync(join(ROOT, 'apps-script/Code.gs'), 'utf8');
    const aksi = [...api.matchAll(/^\s*\| '([a-z]+\.[a-zA-Z]+)'/gm)].map((m) => m[1]);
    expect(aksi.length).toBeGreaterThan(0);
    for (const a of aksi) {
      expect(kode, `Handler Apps Script untuk ${a} tidak ada`).toContain(`case '${a}':`);
    }
  });

  it('semua pemanggilan rpc memakai aksi yang terdaftar', () => {
    const api = readFileSync(join(ROOT, 'src/lib/api.ts'), 'utf8');
    const terdaftar = new Set([...api.matchAll(/^\s*\| '([a-z]+\.[a-zA-Z]+)'/gm)].map((m) => m[1]));
    for (const { path, isi } of sumberFrontend) {
      for (const m of isi.matchAll(/\brpc(?:<[^>]*>)?\(\s*'([a-z]+\.[a-zA-Z]+)'/g)) {
        expect(terdaftar.has(m[1]), `${path} memanggil aksi tak dikenal ${m[1]}`).toBe(true);
      }
    }
  });

  it('proxy Vercel dan lokal menerima semua aksi di src/lib/api.ts', () => {
    const api = readFileSync(join(ROOT, 'src/lib/api.ts'), 'utf8');
    const aksi = [...api.matchAll(/^\s*\| '([a-z]+\.[a-zA-Z]+)'/gm)].map((m) => m[1]);
    for (const file of ['api/rpc.ts', 'scripts/dev-proxy.mjs']) {
      const isi = readFileSync(join(ROOT, file), 'utf8');
      const cocok = isi.match(/!\/([^/]+)\/\.test\(masukan\.action\)/);
      expect(cocok, `Regex validasi aksi tidak ditemukan di ${file}`).toBeTruthy();
      const re = new RegExp(cocok![1]);
      for (const a of aksi) {
        expect(re.test(a), `${file} menolak aksi valid ${a}`).toBe(true);
      }
    }
  });

  it('unggah nota mengirim nama_file sesuai kontrak receipts.upload', () => {
    const pemanggil = sumberFrontend.filter(({ isi }) =>
      /rpc(?:<[^>]*>)?\(\s*'receipts\.upload'/.test(isi));
    expect(pemanggil.length).toBeGreaterThan(0);
    for (const { path, isi } of pemanggil) {
      const indeks = isi.indexOf("'receipts.upload'");
      const cuplikan = isi.slice(indeks, indeks + 400);
      expect(cuplikan, `${path} belum mengirim nama_file`).toContain('nama_file:');
      expect(cuplikan, `${path} masih mengirim file_name`).not.toContain('file_name:');
    }
  });

  it('rahasia server tidak pernah masuk ke source frontend', () => {
    for (const { path, isi } of sumberFrontend) {
      expect(isi, `${path} menyebut rahasia server`).not.toMatch(/APPS_SCRIPT_URL|API_SECRET|VITE_/);
    }
  });
});
