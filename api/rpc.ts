import type { VercelRequest, VercelResponse } from '@vercel/node';

const COOKIE_NAME = 'buku_servis_session';
const MAX_BODY_BYTES = 4_500_000;
const TIMEOUT_MS = 55_000;

interface RpcEnvelope {
  ok: boolean;
  data?: Record<string, unknown> & { sessionToken?: string; expiresInSeconds?: number };
  error?: { code: string; message: string };
}

function ambilCookie(header: string | undefined, nama: string): string {
  if (!header) return '';
  for (const bagian of header.split(';')) {
    const [k, ...v] = bagian.trim().split('=');
    if (k === nama) return decodeURIComponent(v.join('='));
  }
  return '';
}

function cookieString(nilai: string, maxAge: number, aman: boolean): string {
  const bagian = [
    `${COOKIE_NAME}=${nilai}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ];
  if (aman) bagian.push('Secure');
  return bagian.join('; ');
}

async function kirimKeAppsScript(url: string, body: unknown): Promise<string> {
  const payload = JSON.stringify(body);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const opsi: RequestInit = {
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: { code: 'VALIDATION', message: 'Metode tidak diizinkan.' } });
    return;
  }

  const url = process.env.APPS_SCRIPT_URL;
  const rahasia = process.env.API_SECRET;
  if (!url || !rahasia) {
    res.status(500).json({
      ok: false,
      error: { code: 'SERVER', message: 'Konfigurasi server belum lengkap.' },
    });
    return;
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_BODY_BYTES) {
    res.status(413).json({
      ok: false,
      error: { code: 'VALIDATION', message: 'Ukuran permintaan terlalu besar.' },
    });
    return;
  }

  let masukan: { action?: unknown; payload?: unknown };
  try {
    masukan = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    res.status(400).json({ ok: false, error: { code: 'VALIDATION', message: 'Format JSON tidak valid.' } });
    return;
  }

  if (!masukan || typeof masukan.action !== 'string' || !/^[a-z]+\.[a-zA-Z]+$/.test(masukan.action)) {
    res.status(400).json({ ok: false, error: { code: 'VALIDATION', message: 'Aksi tidak valid.' } });
    return;
  }

  const payload =
    masukan.payload && typeof masukan.payload === 'object' && !Array.isArray(masukan.payload)
      ? (masukan.payload as Record<string, unknown>)
      : {};
  const token = ambilCookie(req.headers.cookie, COOKIE_NAME);
  const host = String(req.headers.host || '');
  const protokol = String(req.headers['x-forwarded-proto'] || '');
  const https = protokol === 'https' || (!host.startsWith('localhost') && !host.startsWith('127.0.0.1'));

  try {
    const teks = await kirimKeAppsScript(url, {
      apiSecret: rahasia,
      action: masukan.action,
      payload,
      sessionToken: token,
    });

    let jawaban: RpcEnvelope;
    try {
      jawaban = JSON.parse(teks) as RpcEnvelope;
    } catch {
      res.status(502).json({
        ok: false,
        error: { code: 'SERVER', message: 'Layanan database belum merespons dengan benar.' },
      });
      return;
    }

    if (jawaban.ok && masukan.action === 'auth.login' && jawaban.data?.sessionToken) {
      const masa = Number(jawaban.data.expiresInSeconds) || 12 * 3600;
      res.setHeader('Set-Cookie', cookieString(jawaban.data.sessionToken, masa, https));
      delete jawaban.data.sessionToken;
      delete jawaban.data.expiresInSeconds;
    }
    if (masukan.action === 'auth.logout') {
      res.setHeader('Set-Cookie', cookieString('', 0, https));
    }

    res.status(200).json(jawaban);
  } catch (err) {
    console.error('Proxy /api/rpc gagal:', err);
    res.status(502).json({
      ok: false,
      error: { code: 'SERVER', message: 'Belum tersambung ke server. Periksa koneksi lalu coba lagi.' },
    });
  }
}
