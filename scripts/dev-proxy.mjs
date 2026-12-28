import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = Number(process.env.DEV_PROXY_PORT) || 3000;
const COOKIE_NAME = 'buku_servis_session';
const MAX_BODY_BYTES = 4_500_000;
const TIMEOUT_MS = 55_000;

function muatEnv(nama) {
  let teks;
  try {
    teks = readFileSync(resolve(ROOT, nama), 'utf8');
  } catch {
    return;
  }
  for (const baris of teks.split(/\r?\n/)) {
    const cocok = baris.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!cocok) continue;
    const [, kunci, nilaiMentah] = cocok;
    if (process.env[kunci] !== undefined) continue;
    let nilai = nilaiMentah.trim();
    if ((nilai.startsWith('"') && nilai.endsWith('"')) || (nilai.startsWith("'") && nilai.endsWith("'"))) {
      nilai = nilai.slice(1, -1);
    }
    process.env[kunci] = nilai;
  }
}

muatEnv('.env.local');
muatEnv('.env');

function ambilCookie(header, nama) {
  if (!header) return '';
  for (const bagian of header.split(';')) {
    const [k, ...v] = bagian.trim().split('=');
    if (k === nama) return decodeURIComponent(v.join('='));
  }
  return '';
}

function cookieString(nilai, maxAge) {
  return [
    `${COOKIE_NAME}=${nilai}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ].join('; ');
}

async function kirimKeAppsScript(url, body) {
  const payload = JSON.stringify(body);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const opsi = {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: payload,
    signal,
  };

  // Satu POST saja: mengirim ulang POST dapat menggandakan efek sisi (mis. login pertama).
  const pertama = await fetch(url, { ...opsi, redirect: 'manual' });
  if (pertama.status === 301 || pertama.status === 302 || pertama.status === 303) {
    const lokasi = pertama.headers.get('location');
    if (lokasi) {
      return (await fetch(new URL(lokasi, url).toString(), { method: 'GET', signal })).text();
    }
    return pertama.text();
  }
  return pertama.text();
}

function kirim(res, status, obj, cookie) {
  const header = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  if (cookie) header['set-cookie'] = cookie;
  res.writeHead(status, header);
  res.end(JSON.stringify(obj));
}

const server = createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/api/rpc') {
    kirim(res, 404, { ok: false, error: { code: 'VALIDATION', message: 'Rute tidak ditemukan.' } });
    return;
  }

  const url = process.env.APPS_SCRIPT_URL;
  const rahasia = process.env.API_SECRET;
  if (!url || !rahasia) {
    kirim(res, 500, {
      ok: false,
      error: { code: 'SERVER', message: 'Konfigurasi server belum lengkap. Isi APPS_SCRIPT_URL dan API_SECRET di .env lokal.' },
    });
    return;
  }

  const potongan = [];
  let ukuran = 0;
  for await (const bagian of req) {
    ukuran += bagian.length;
    if (ukuran > MAX_BODY_BYTES) {
      kirim(res, 413, { ok: false, error: { code: 'VALIDATION', message: 'Ukuran permintaan terlalu besar.' } });
      return;
    }
    potongan.push(bagian);
  }

  let masukan;
  try {
    masukan = JSON.parse(Buffer.concat(potongan).toString('utf8'));
  } catch {
    kirim(res, 400, { ok: false, error: { code: 'VALIDATION', message: 'Format JSON tidak valid.' } });
    return;
  }

  if (!masukan || typeof masukan.action !== 'string' || !/^[a-z]+\.[a-zA-Z]+$/.test(masukan.action)) {
    kirim(res, 400, { ok: false, error: { code: 'VALIDATION', message: 'Aksi tidak valid.' } });
    return;
  }

  const payload = masukan.payload && typeof masukan.payload === 'object' && !Array.isArray(masukan.payload)
    ? masukan.payload
    : {};
  const token = ambilCookie(req.headers.cookie, COOKIE_NAME);

  try {
    const teks = await kirimKeAppsScript(url, {
      apiSecret: rahasia,
      action: masukan.action,
      payload,
      sessionToken: token,
    });
    let jawaban;
    try {
      jawaban = JSON.parse(teks);
    } catch {
      kirim(res, 502, {
        ok: false,
        error: { code: 'SERVER', message: 'Layanan database belum merespons dengan benar.' },
      });
      return;
    }

    let cookie;
    if (jawaban.ok && masukan.action === 'auth.login' && jawaban.data?.sessionToken) {
      const masa = Number(jawaban.data.expiresInSeconds) || 12 * 3600;
      cookie = cookieString(jawaban.data.sessionToken, masa);
      delete jawaban.data.sessionToken;
      delete jawaban.data.expiresInSeconds;
    }
    if (masukan.action === 'auth.logout') {
      cookie = cookieString('', 0);
    }
    kirim(res, 200, jawaban, cookie);
  } catch (err) {
    console.error('Proxy lokal /api/rpc gagal:', err);
    kirim(res, 502, {
      ok: false,
      error: { code: 'SERVER', message: 'Belum tersambung ke server. Periksa koneksi lalu coba lagi.' },
    });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Proxy lokal Buku Servis aktif di http://127.0.0.1:${PORT}/api/rpc`);
  if (!process.env.APPS_SCRIPT_URL || !process.env.API_SECRET) {
    console.warn('Peringatan: APPS_SCRIPT_URL atau API_SECRET belum terisi di .env / .env.local');
  }
});
