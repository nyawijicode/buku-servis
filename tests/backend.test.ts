import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';

const HEADERS: Record<string, string[]> = {
  users: ['user_id', 'username', 'password_awal', 'password_hash', 'salt', 'nama', 'role', 'status', 'terakhir_login', 'created_at'],
  sessions: ['token_hash', 'user_id', 'created_at', 'expires_at'],
  kendaraan: ['kendaraan_id', 'jenis', 'nama_unit', 'merek', 'model', 'tahun', 'plat_nomor', 'jenis_bbm', 'odometer_terakhir', 'status', 'catatan', 'created_by', 'created_at', 'updated_at'],
  transaksi: ['transaksi_id', 'kendaraan_id', 'tanggal', 'odometer', 'bengkel', 'no_nota', 'subtotal', 'diskon', 'biaya_lain', 'total', 'catatan', 'sumber', 'nota_id', 'status', 'request_id', 'created_by', 'created_at', 'updated_at'],
  detail_transaksi: ['detail_id', 'transaksi_id', 'kategori_id', 'nama_item', 'qty', 'satuan', 'harga_satuan', 'subtotal'],
  nota: ['nota_id', 'transaksi_id', 'drive_file_id', 'nama_file', 'mime_type', 'ukuran_byte', 'ocr_status', 'ocr_teks_mentah', 'uploaded_by', 'uploaded_at'],
  kategori: ['kategori_id', 'nama', 'berlaku_untuk', 'status'],
  konfigurasi_bbm: ['bbm_id', 'jenis_bbm', 'harga_per_liter', 'status', 'updated_at'],
  riwayat_bbm: ['bbm_log_id', 'kendaraan_id', 'tanggal', 'jenis_bbm', 'odometer_sebelum', 'odometer_baru', 'jarak', 'nominal', 'harga_per_liter', 'liter', 'konsumsi_km_per_liter', 'spbu', 'no_nota', 'nota_id', 'catatan', 'status', 'request_id', 'created_by', 'created_at', 'updated_at'],
  pengaturan: ['kunci', 'nilai', 'keterangan'],
  log_aktivitas: ['log_id', 'waktu', 'user_id', 'aksi', 'entitas', 'entitas_id', 'detail'],
};

type Sel = string | number;
type Baris = Sel[];

interface Envelope {
  ok: boolean;
  data?: Record<string, any>;
  error?: { code: string; message: string };
}

interface Backend {
  ctx: Record<string, any>;
  sheets: Record<string, Baris[]>;
  call: (action: string, payload?: object, token?: string) => Envelope;
  rows: (sheet: string) => Record<string, Sel>[];
  tulisUrutan: string[];
  ocrText: string;
}

function signedBytes(buf: Buffer): number[] {
  return Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
}

function buatBackend(): Backend {
  const sheets: Record<string, Baris[]> = {};
  for (const [nama, header] of Object.entries(HEADERS)) {
    sheets[nama] = [header.slice()];
  }
  sheets.users.push(['USR-001', 'admin', 'Servis#Rawat-2026', '', '', 'Admin', 'admin', 'Aktif', '', '']);
  sheets.users.push(['USR-002', 'operator', 'Servis#Operator-2026', '', '', 'Operator', 'operator', 'Aktif', '', '']);
  sheets.users.push(['USR-003', 'owner', 'Servis#Owner-2026', '', '', 'Owner', 'owner', 'Aktif', '', '']);
  sheets.kendaraan.push(['KND-001', 'Motor', 'Beat', 'Honda', 'Beat', '2024', 'B 1234 ABC', 'Pertalite', 10000, 'Aktif', '', 'USR-001', '', '']);
  sheets.kendaraan.push(['KND-005', 'Mobil', 'Avanza', 'Toyota', 'Avanza', '2022', 'B 9999 XYZ', 'Pertamax', 40000, 'Tidak Aktif', '', 'USR-001', '', '']);
  sheets.kategori.push(['KTG-01', 'Ganti oli mesin', 'Keduanya', 'Aktif']);
  sheets.kategori.push(['KTG-02', 'Rem', 'Keduanya', 'Aktif']);
  sheets.pengaturan.push(['nama_aplikasi', 'Buku Servis', '']);
  sheets.pengaturan.push(['zona_waktu', 'Asia/Jakarta', '']);
  sheets.pengaturan.push(['sesi_berlaku_jam', '12', '']);
  sheets.pengaturan.push(['maks_ukuran_nota_byte', '1500000', '']);
  sheets.pengaturan.push(['ocr_bahasa', 'id', '']);
  sheets.pengaturan.push(['drive_folder_nota_id', '', '']);

  const props = new Map<string, string>([['SPREADSHEET_ID', 'dummy-id'], ['API_SECRET', 'rahasia-uji']]);
  const cache = new Map<string, { nilai: string; kedaluwarsa: number }>();
  const tulisUrutan: string[] = [];
  const driveFiles = new Map<string, { metadata: any; blob: any }>();
  let driveCounter = 0;
  const backend: Backend = {
    ctx: {}, sheets, tulisUrutan, ocrText: '',
    rows: (nama) => {
      const h = HEADERS[nama];
      return sheets[nama].slice(1).filter((r) => r.some((c) => c !== '' && c !== null && c !== undefined))
        .map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
    },
    call: (action, payload = {}, token = '') => {
      const jawaban = backend.ctx.doPost({
        postData: { contents: JSON.stringify({ apiSecret: 'rahasia-uji', action, payload, sessionToken: token }) },
      });
      return JSON.parse(jawaban.text) as Envelope;
    },
  };

  const buatSheet = (nama: string) => ({
    getLastColumn: () => HEADERS[nama].length,
    getLastRow: () => {
      let terakhir = 1;
      sheets[nama].forEach((baris, i) => {
        if (baris.some((c) => c !== '' && c !== null && c !== undefined)) terakhir = i + 1;
      });
      return terakhir;
    },
    getRange: (row: number, col: number, numRows: number, numCols: number) => ({
      getValues: () => {
        const out: Baris[] = [];
        for (let r = 0; r < numRows; r++) {
          const baris = sheets[nama][row - 1 + r] || [];
          const ar: Baris = [];
          for (let c = 0; c < numCols; c++) ar.push(baris[col - 1 + c] ?? '');
          out.push(ar);
        }
        return out;
      },
      setValues: (nilai: Baris[]) => {
        tulisUrutan.push(nama);
        nilai.forEach((baris, r) => {
          const target = row - 1 + r;
          while (sheets[nama].length <= target) sheets[nama].push(HEADERS[nama].map(() => ''));
          baris.forEach((v, c) => {
            sheets[nama][target][col - 1 + c] = v === undefined || v === null ? '' : v;
          });
        });
      },
      clearContent: () => {
        for (let r = 0; r < numRows; r++) {
          const target = row - 1 + r;
          if (!sheets[nama][target]) continue;
          for (let c = 0; c < numCols; c++) sheets[nama][target][col - 1 + c] = '';
        }
      },
    }),
  });

  const formatTanggal = (tanggal: Date | string, tz: string, fmt: string) => {
    const d = new Date(tanggal);
    const bagian = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      timeZoneName: 'longOffset',
    }).formatToParts(d);
    const p: Record<string, string> = {};
    for (const b of bagian) p[b.type] = b.value;
    const offset = (p.timeZoneName || 'GMT+00:00').replace('GMT', '') || '+00:00';
    return fmt.replace(/'/g, '')
      .replace(/yyyy/g, p.year).replace(/MM/g, p.month).replace(/dd/g, p.day)
      .replace(/HH/g, p.hour).replace(/mm/g, p.minute).replace(/ss/g, p.second)
      .replace(/XXX/g, offset === '+00:00' ? 'Z' : offset);
  };

  backend.ctx = {
    console: { log: () => {}, warn: () => {}, error: () => {} },
    SpreadsheetApp: { openById: () => ({ getSheetByName: (n: string) => (sheets[n] ? buatSheet(n) : null) }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) || null,
        setProperty: (k: string, v: string) => { props.set(k, String(v)); },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => {
          const v = cache.get(k);
          if (!v) return null;
          if (v.kedaluwarsa <= Date.now()) { cache.delete(k); return null; }
          return v.nilai;
        },
        put: (k: string, v: string, detik: number) => { cache.set(k, { nilai: String(v), kedaluwarsa: Date.now() + detik * 1000 }); },
        remove: (k: string) => { cache.delete(k); },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (teks: string) => ({ text: teks, setMimeType() { return this; } }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_alg: string, teks: string) => signedBytes(createHash('sha256').update(String(teks), 'utf8').digest()),
      base64Encode: (bytes: number[]) => Buffer.from(bytes.map((b) => (b < 0 ? b + 256 : b))).toString('base64'),
      base64Decode: (teks: string) => signedBytes(Buffer.from(String(teks), 'base64')),
      getUuid: () => randomUUID(),
      formatDate: formatTanggal,
      newBlob: (bytes: number[], mimeType: string, name: string) => ({
        getBytes: () => bytes,
        getContentType: () => mimeType,
        getName: () => name,
        getDataAsString: () => Buffer.from(bytes.map((b) => (b < 0 ? b + 256 : b))).toString('utf8'),
      }),
    },
    Drive: {
      Files: {
        create: (metadata: any, blob?: any) => {
          const id = 'DRV-' + (++driveCounter);
          driveFiles.set(id, { metadata, blob });
          return { id };
        },
        export: (_id: string, _mime: string) => ({ getDataAsString: () => backend.ocrText }),
        remove: (id: string) => { driveFiles.delete(id); },
      },
    },
    DriveApp: {
      getFileById: (id: string) => {
        const f = driveFiles.get(id);
        if (!f) throw new Error('File tidak ada');
        return { getBlob: () => f.blob };
      },
    },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ create: () => ({ getTriggerId: () => 'TRG-1' }) }) }) }) },
  };

  const context = createContext(backend.ctx);
  for (const nama of ['parser.gs', 'ocr.gs', 'auth.gs', 'repo.gs', 'Code.gs']) {
    runInContext(readFileSync(resolve('apps-script', nama), 'utf8'), context);
  }
  return backend;
}

const ITEM = { kategori_id: 'KTG-01', nama_item: 'Oli mesin 10W30', qty: 1, satuan: 'pcs', harga_satuan: 45000 };
const TRANSAKSI = {
  kendaraan_id: 'KND-001', tanggal: '2026-12-22', odometer: 12000,
  bengkel: 'Bengkel Jaya', no_nota: 'INV-01', items: [ITEM],
  diskon: 0, biaya_lain: 5000, catatan: '', sumber: 'Manual',
};

describe('backend Apps Script (kontrak PRD)', () => {
  let be: Backend;
  let tokenAdmin: string;
  let tokenOperator: string;

  beforeEach(() => {
    be = buatBackend();
    tokenAdmin = String(be.call('auth.login', { username: 'admin', password: 'Servis#Rawat-2026' }).data?.sessionToken);
    tokenOperator = String(be.call('auth.login', { username: 'operator', password: 'Servis#Operator-2026' }).data?.sessionToken);
  });

  it('login pertama mengosongkan password_awal dan hanya menyimpan hash sesi', () => {
    const users = be.rows('users');
    expect(users[0].password_awal).toBe('');
    expect(String(users[0].password_hash)).toHaveLength(64);
    expect(String(users[0].salt)).not.toBe('');
    const sesi = be.rows('sessions');
    const hashToken = createHash('sha256').update(tokenAdmin, 'utf8').digest('hex');
    expect(sesi.some((s) => s.token_hash === hashToken)).toBe(true);
    expect(sesi.some((s) => String(s.token_hash) === tokenAdmin)).toBe(false);
    expect(be.call('auth.me', {}, tokenAdmin).data?.user.role).toBe('admin');
    expect(be.call('auth.login', { username: 'admin', password: 'Servis#Rawat-2026' }).ok).toBe(true);
  });

  it('mengunci username setelah 5 kali gagal dengan pesan yang sama', () => {
    for (let i = 0; i < 5; i++) {
      const r = be.call('auth.login', { username: 'operator', password: 'salah' });
      expect(r.error?.message).toBe('Username atau password salah');
    }
    const terkunci = be.call('auth.login', { username: 'operator', password: 'Servis#Operator-2026' });
    expect(terkunci.ok).toBe(false);
    expect(terkunci.error?.message).toBe('Username atau password salah');
  });

  it('mencegah simpan ganda dengan request_id dan menulis detail sebelum transaksi', () => {
    be.tulisUrutan.length = 0;
    const pertama = be.call('transactions.save', { ...TRANSAKSI, request_id: 'req-uuid-1' }, tokenAdmin);
    expect(pertama.ok).toBe(true);
    expect(pertama.data?.duplicate).toBe(false);
    const indeksDetail = be.tulisUrutan.lastIndexOf('detail_transaksi');
    const indeksTrx = be.tulisUrutan.lastIndexOf('transaksi');
    expect(indeksDetail).toBeGreaterThan(-1);
    expect(indeksDetail).toBeLessThan(indeksTrx);

    const kedua = be.call('transactions.save', {
      ...TRANSAKSI, request_id: 'req-uuid-1', bengkel: 'Bengkel Lain',
    }, tokenAdmin);
    expect(kedua.ok).toBe(true);
    expect(kedua.data?.duplicate).toBe(true);
    expect(kedua.data?.transaction.transaksi.transaksi_id).toBe(pertama.data?.transaction.transaksi.transaksi_id);
    expect(be.rows('transaksi')).toHaveLength(1);
  });

  it('tidak pernah menyimpan hasil OCR tanpa pemeriksaan pengguna', () => {
    const gambar = Buffer.from('foto-nota').toString('base64');
    const unggah = be.call('receipts.upload', {
      nama_file: 'nota.jpg', mime_type: 'image/jpeg', data_base64: gambar, skip_ocr: true,
    }, tokenAdmin);
    expect(unggah.ok).toBe(true);
    const notaId = String(unggah.data?.nota.nota_id);
    expect(be.rows('nota')[0].transaksi_id).toBe('');

    const payloadOcr = { ...TRANSAKSI, sumber: 'OCR', nota_id: notaId, request_id: 'req-ocr-1' };
    const tanpaCek = be.call('transactions.save', payloadOcr, tokenAdmin);
    expect(tanpaCek.ok).toBe(false);
    expect(tanpaCek.error?.code).toBe('VALIDATION');
    expect(be.rows('transaksi')).toHaveLength(0);

    const totalBedapayload = {
      ...payloadOcr, ocr_reviewed: true, ocr_receipt_total: 99000,
      items: [ITEM], biaya_lain: 0,
    };
    const belumCekTotal = be.call('transactions.save', totalBedapayload, tokenAdmin);
    expect(belumCekTotal.ok).toBe(false);
    expect(be.rows('transaksi')).toHaveLength(0);

    const sudahCek = be.call('transactions.save', {
      ...totalBedapayload, ocr_total_checked: true,
    }, tokenAdmin);
    expect(sudahCek.ok).toBe(true);
    expect(sudahCek.data?.transaction.transaksi.sumber).toBe('OCR');
    expect(be.rows('nota')[0].transaksi_id).toBe(sudahCek.data?.transaction.transaksi.transaksi_id);
  });

  it('membuang draft nota tanpa membuat baris transaksi', () => {
    const unggah = be.call('receipts.upload', {
      nama_file: 'nota.jpg', mime_type: 'image/jpeg', data_base64: Buffer.from('x').toString('base64'), skip_ocr: true,
    }, tokenAdmin);
    expect(be.call('receipts.discard', { nota_id: unggah.data?.nota.nota_id }, tokenAdmin).ok).toBe(true);
    expect(be.rows('nota')).toHaveLength(0);
    expect(be.rows('transaksi')).toHaveLength(0);
  });

  it('menjalankan OCR lewat modul ocr.gs saat upload', () => {
    be.ocrText = [
      'BENGKEL JAYA MOTOR',
      'TGL 22/12/2026',
      'OLI MESIN 10W30 45.000',
      'TOTAL 45.000',
    ].join('\n');
    const unggah = be.call('receipts.upload', {
      nama_file: 'nota.jpg', mime_type: 'image/jpeg', data_base64: Buffer.from('x').toString('base64'),
    }, tokenAdmin);
    expect(unggah.ok).toBe(true);
    expect(unggah.data?.nota.ocr_status).toBe('Berhasil');
    expect(unggah.data?.parsed.fields.tanggal).toBe('2026-12-22');
    expect(unggah.data?.parsed.total_cocok).toBe(true);
    expect(be.rows('nota')[0].ocr_teks_mentah).toContain('BENGKEL JAYA MOTOR');
  });

  it('menangani Drive.Files.export yang mengembalikan string langsung atau byte array', () => {
    expect(be.ctx.ekstrakTeksEkspor_('  TOTAL 45.000  ')).toBe('TOTAL 45.000');
    expect(be.ctx.ekstrakTeksEkspor_(signedBytes(Buffer.from('OLI 45.000')))).toBe('OLI 45.000');
    expect(be.ctx.ekstrakTeksEkspor_({ getDataAsString: () => 'BAN 90.000' })).toBe('BAN 90.000');
    expect(be.ctx.ekstrakTeksEkspor_({ getBlob: () => ({ getDataAsString: () => 'REM 30.000' }) })).toBe('REM 30.000');
    expect(be.ctx.ekstrakDariHttp200_(new Error('HttpResponseException: Kode Respons: 200. Pesan: OLI MESIN\n45.000'))).toBe('OLI MESIN\n45.000');
    expect(be.ctx.ekstrakDariHttp200_(new Error('HttpResponseException: Response Code: 200. Message: REM\n30.000'))).toBe('REM\n30.000');
    expect(be.ctx.ekstrakDariHttp200_(new Error('HttpResponseException: Kode Respons: 403. Pesan: Forbidden'))).toBeNull();
  });

  it('operator tidak bisa membatalkan transaksi lewat API', () => {
    const simpan = be.call('transactions.save', { ...TRANSAKSI, request_id: 'req-batal' }, tokenAdmin);
    const id = simpan.data?.transaction.transaksi.transaksi_id;
    const dibatalkan = be.call('transactions.cancel', { transaksi_id: id, alasan: 'salah' }, tokenOperator);
    expect(dibatalkan.ok).toBe(false);
    expect(dibatalkan.error?.code).toBe('FORBIDDEN');
    expect(be.rows('transaksi')[0].status).toBe('Tersimpan');
  });

  it('transaksi dibatalkan tidak dihitung di riwayat maupun laporan', () => {
    const simpan = be.call('transactions.save', { ...TRANSAKSI, request_id: 'req-laporan' }, tokenAdmin);
    const id = simpan.data?.transaction.transaksi.transaksi_id;
    expect(be.call('reports.summary', {}, tokenAdmin).data?.total_biaya).toBe(50000);
    expect(be.call('transactions.cancel', { transaksi_id: id, alasan: 'duplikat' }, tokenAdmin).ok).toBe(true);
    expect(be.call('reports.summary', {}, tokenAdmin).data?.total_biaya).toBe(0);
    expect(be.call('transactions.list', {}, tokenAdmin).data?.total).toBe(0);
    expect(be.call('transactions.get', { transaksi_id: id }, tokenAdmin).data?.transaksi.status).toBe('Dibatalkan');
  });

  it('mengedit unit yang sudah ada, melindungi plat unik, dan mencegah formula injection', () => {
    const ubah = be.call('vehicles.save', {
      kendaraan_id: 'KND-001', jenis: 'Motor', nama_unit: '=SUM(A1:A2)',
      merek: 'Honda', model: 'Beat', tahun: '2024', plat_nomor: 'b 1234 abc',
      odometer_terakhir: 11000, catatan: '',
    }, tokenAdmin);
    expect(ubah.ok).toBe(true);
    expect(be.rows('kendaraan')[0].nama_unit).toBe("'=SUM(A1:A2)");
    expect(be.rows('kendaraan')[0].odometer_terakhir).toBe(11000);

    const duplikat = be.call('vehicles.save', {
      jenis: 'Motor', nama_unit: 'Unit Baru', plat_nomor: 'B1234ABC',
      tahun: '2025', odometer_terakhir: 0,
    }, tokenAdmin);
    expect(duplikat.error?.code).toBe('DUPLICATE');
  });

  it('menolak unit nonaktif pada transaksi baru tetapi tetap bisa difilter di riwayat', () => {
    const ditolak = be.call('transactions.save', {
      ...TRANSAKSI, kendaraan_id: 'KND-005', request_id: 'req-nonaktif',
    }, tokenAdmin);
    expect(ditolak.ok).toBe(false);
    expect(ditolak.error?.code).toBe('VALIDATION');

    be.sheets.transaksi.push([
      'TRX-LAMA', 'KND-005', '2026-08-10', 39000, 'Bengkel Lama', '', 200000, 0, 0, 200000,
      '', 'Manual', '', 'Tersimpan', 'req-lama', 'USR-001', '', '',
    ]);
    be.sheets.detail_transaksi.push(['DTL-LAMA', 'TRX-LAMA', 'KTG-02', 'Kampas rem', 1, 'pcs', 200000, 200000]);
    const daftar = be.call('transactions.list', { kendaraan_ids: ['KND-005'] }, tokenAdmin);
    expect(daftar.data?.total).toBe(1);
    expect(daftar.data?.items[0].plat_nomor).toBe('B 9999 XYZ');
  });

  it('memberi peringatan odometer lebih kecil tetapi tetap menyimpan', () => {
    const hasil = be.call('transactions.save', {
      ...TRANSAKSI, odometer: 8000, request_id: 'req-km',
    }, tokenAdmin);
    expect(hasil.ok).toBe(true);
    expect(hasil.data?.odometer_warning).toBe(true);
    expect(be.rows('transaksi')).toHaveLength(1);
  });

  it('membersihkan draft nota lama dan sesi kedaluwarsa lewat trigger harian', () => {
    const lampau = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    be.sheets.nota.push(['NTA-LAMA', '', 'DRV-LAMA', 'lama.jpg', 'image/jpeg', 100, 'Dilewati', '', 'USR-001', lampau]);
    be.sheets.sessions.push(['HASH-KEDALUWARSA', 'USR-001', lampau, lampau]);
    const hasil = be.ctx.cleanupDrafts();
    expect(hasil.draft_dihapus).toBe(1);
    expect(be.rows('nota')).toHaveLength(0);
    expect(be.rows('sessions').some((s) => s.token_hash === 'HASH-KEDALUWARSA')).toBe(false);
    expect(be.rows('sessions').some((s) => s.token_hash === createHash('sha256').update(tokenAdmin, 'utf8').digest('hex'))).toBe(true);
  });

  it('menyimpan riwayat BBM, menghitung liter & km/L otomatis, dan mengambil odometer terakhir', () => {
    const cfg = be.call('fuel.configList', {}, tokenAdmin);
    expect(cfg.ok).toBe(true);
    expect(cfg.data?.some((c: any) => c.jenis_bbm === 'Pertalite' && c.harga_per_liter === 10000)).toBe(true);

    const awalOdo = be.call('fuel.lastOdometer', { kendaraan_id: 'KND-001' }, tokenAdmin);
    expect(awalOdo.ok).toBe(true);
    expect(awalOdo.data?.odometer_sebelum).toBe(10000);
    expect(awalOdo.data?.sumber).toBe('servis');

    const simpan = be.call('fuel.save', {
      request_id: 'req-bbm-1',
      kendaraan_id: 'KND-001',
      tanggal: '2026-12-28',
      jenis_bbm: 'Pertalite',
      odometer_sebelum: 10000,
      odometer_baru: 10180,
      nominal: 40000,
      harga_per_liter: 10000,
      spbu: 'SPBU 34-401',
      no_nota: 'BBM-01',
      catatan: '',
    }, tokenAdmin);
    expect(simpan.ok).toBe(true);
    expect(simpan.data?.fuel.log.jarak).toBe(180);
    expect(simpan.data?.fuel.log.liter).toBe(4);
    expect(simpan.data?.fuel.log.konsumsi_km_per_liter).toBe(45);

    const odoBerikut = be.call('fuel.lastOdometer', { kendaraan_id: 'KND-001' }, tokenAdmin);
    expect(odoBerikut.data?.odometer_sebelum).toBe(10180);
    expect(odoBerikut.data?.sumber).toBe('bbm');

    const daftar = be.call('fuel.list', {}, tokenAdmin);
    expect(daftar.ok).toBe(true);
    expect(daftar.data?.summary.total_liter).toBe(4);
    expect(daftar.data?.summary.rata_rata_km_per_liter).toBe(45);
  });

  it('tetap membuat bbm_log_id baru meski ada baris tanpa ID di sheet riwayat_bbm', () => {
    be.sheets.riwayat_bbm.push([
      '', 'KND-001', '2026-12-27', 'Pertalite', 9800, 9900, 100, 20000, 10000, 2, 50,
      'SPBU', '', '', '', 'Tersimpan', 'req-tanpa-id', 'USR-001', '', '',
    ]);
    const simpan = be.call('fuel.save', {
      request_id: 'req-bbm-baru',
      kendaraan_id: 'KND-001',
      tanggal: '2026-12-28',
      jenis_bbm: 'Pertalite',
      odometer_sebelum: 10000,
      odometer_baru: 10090,
      nominal: 20000,
      harga_per_liter: 10000,
      spbu: 'SPBU',
      no_nota: '',
      catatan: '',
    }, tokenAdmin);
    expect(simpan.ok).toBe(true);
    expect(simpan.data?.fuel.log.bbm_log_id).toMatch(/^BBM-\d{8}-\d+$/);
  });

  it('memisahkan data per user (owner/operator), memberi akses semua + filter user ke admin, dan menghapus data operator > 30 hari', () => {
    const tokenOwner = String(be.call('auth.login', { username: 'owner', password: 'Servis#Owner-2026' }).data?.sessionToken);

    // Operator & Owner hanya melihat unit mereka masing-masing; Admin melihat semua.
    const uOp = be.call('vehicles.save', {
      jenis: 'Motor', nama_unit: 'Vario Op', plat_nomor: 'H 1111 OP', tahun: '2025', odometer_terakhir: 1000,
    }, tokenOperator);
    const uOwn = be.call('vehicles.save', {
      jenis: 'Mobil', nama_unit: 'Brio Own', plat_nomor: 'H 2222 OW', tahun: '2025', odometer_terakhir: 2000,
    }, tokenOwner);
    expect(uOp.ok && uOwn.ok).toBe(true);

    const listOp = be.call('vehicles.list', {}, tokenOperator);
    const listOwn = be.call('vehicles.list', {}, tokenOwner);
    const listAdm = be.call('vehicles.list', {}, tokenAdmin);
    expect(listOp.data?.map((v: any) => v.kendaraan_id)).toEqual([uOp.data?.kendaraan_id]);
    expect(listOwn.data?.map((v: any) => v.kendaraan_id)).toEqual([uOwn.data?.kendaraan_id]);
    expect(listAdm.data?.length).toBe(4);

    // Admin bisa melihat daftar user dan memfilter transaksi per user.
    const usersAdm = be.call('users.list', {}, tokenAdmin);
    expect(usersAdm.ok).toBe(true);
    expect(usersAdm.data?.some((u: any) => u.role === 'owner')).toBe(true);
    expect(be.call('users.list', {}, tokenOwner).error?.code).toBe('FORBIDDEN');

    be.call('transactions.save', {
      ...TRANSAKSI, kendaraan_id: uOp.data?.kendaraan_id, request_id: 'req-op-1',
    }, tokenOperator);
    be.call('transactions.save', {
      ...TRANSAKSI, kendaraan_id: uOwn.data?.kendaraan_id, request_id: 'req-own-1',
    }, tokenOwner);

    expect(be.call('transactions.list', {}, tokenOperator).data?.total).toBe(1);
    expect(be.call('transactions.list', {}, tokenOwner).data?.total).toBe(1);
    expect(be.call('transactions.list', {}, tokenAdmin).data?.total).toBe(2);
    expect(be.call('transactions.list', { created_by: 'USR-003' }, tokenAdmin).data?.total).toBe(1);

    // Data operator > 30 hari terhapus otomatis, sedangkan data owner & admin tetap aman.
    const lewat31Hari = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();
    const idxOpTrx = be.sheets.transaksi.findIndex((r) => r[15] === 'USR-002');
    const idxOwnTrx = be.sheets.transaksi.findIndex((r) => r[15] === 'USR-003');
    be.sheets.transaksi[idxOpTrx][16] = lewat31Hari;
    be.sheets.transaksi[idxOwnTrx][16] = lewat31Hari;

    const bersih = be.ctx.cleanupDrafts();
    expect(bersih.operator_transaksi_dihapus).toBe(1);
    expect(be.rows('transaksi')).toHaveLength(1);
    expect(be.rows('transaksi')[0].created_by).toBe('USR-003');
  });

  it('mengelola user CRUD (tambah, ubah, nonaktifkan, hapus) hanya oleh admin', () => {
    const tokenOwner = String(be.call('auth.login', { username: 'owner', password: 'Servis#Owner-2026' }).data?.sessionToken);

    const ditolak = be.call('users.save', {
      username: 'budi_op', nama: 'Budi', role: 'operator', status: 'Aktif', password: 'Password123',
    }, tokenOwner);
    expect(ditolak.ok).toBe(false);
    expect(ditolak.error?.code).toBe('FORBIDDEN');

    const tambah = be.call('users.save', {
      username: 'budi_owner', nama: 'Budi Owner', role: 'owner', status: 'Aktif', password: 'Password123',
    }, tokenAdmin);
    expect(tambah.ok).toBe(true);
    const idBaru = String(tambah.data?.user_id);
    expect(idBaru).toMatch(/^USR-\d+$/);

    const loginBaru = be.call('auth.login', { username: 'budi_owner', password: 'Password123' });
    expect(loginBaru.ok).toBe(true);
    expect(loginBaru.data?.user.role).toBe('owner');

    const ubah = be.call('users.save', {
      user_id: idBaru, username: 'budi_owner', nama: 'Budi Diubah', role: 'operator', status: 'Tidak Aktif', password: '',
    }, tokenAdmin);
    expect(ubah.ok).toBe(true);
    expect(ubah.data?.nama).toBe('Budi Diubah');
    expect(ubah.data?.status).toBe('Tidak Aktif');

    const hapus = be.call('users.delete', { user_id: idBaru }, tokenAdmin);
    expect(hapus.ok).toBe(true);
    expect(be.rows('users').some((u) => u.user_id === idBaru)).toBe(false);
  });
});
