import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const kode = readFileSync(resolve('apps-script/parser.gs'), 'utf8');
const ctx: Record<string, unknown> = {};
runInNewContext(kode, ctx);

const kategori = [
  { kategori_id: 'KTG-01', nama: 'Ganti oli mesin', berlaku_untuk: 'Keduanya', status: 'Aktif' },
  { kategori_id: 'KTG-02', nama: 'Rem', berlaku_untuk: 'Keduanya', status: 'Aktif' },
  { kategori_id: 'KTG-03', nama: 'Filter', berlaku_untuk: 'Keduanya', status: 'Tidak Aktif' },
];

const parseIndonesianNumber = ctx.parseIndonesianNumber as (s: string) => number | null;
const parseOcrDate = ctx.parseOcrDate as (s: string) => string | null;
const parseReceiptText = ctx.parseReceiptText as (s: string, k: typeof kategori) => {
  fields: { tanggal: string; bengkel: string; no_nota: string; odometer: string; total_nota: number | null };
  items: Array<{ nama_item: string; qty: number; satuan: string; harga_satuan: number; kategori_id: string; kategori_nama: string }>;
  subtotal_item: number;
  total_cocok: boolean;
};

describe('parser nota OCR', () => {
  it('membaca angka format Indonesia', () => {
    expect(parseIndonesianNumber('45.000')).toBe(45000);
    expect(parseIndonesianNumber('40-000')).toBe(40000);
    expect(parseIndonesianNumber('Rp45.000,-')).toBe(45000);
    expect(parseIndonesianNumber('1.250.500')).toBe(1250500);
    expect(parseIndonesianNumber('12,5')).toBe(12.5);
    expect(parseIndonesianNumber('abc')).toBeNull();
    expect(parseIndonesianNumber('')).toBeNull();
  });

  it('membaca tanggal dalam beberapa format', () => {
    expect(parseOcrDate('TGL 22/12/2026')).toBe('2026-12-22');
    expect(parseOcrDate('22-12-26')).toBe('2026-12-22');
    expect(parseOcrDate('22 Des 2026')).toBe('2026-12-22');
    expect(parseOcrDate('2026-12-22')).toBe('2026-12-22');
    expect(parseOcrDate('31/02/2026')).toBeNull();
    expect(parseOcrDate('tidak ada tanggal')).toBeNull();
  });

  it('mengurai nota bengkel dan menyarankan kategori aktif', () => {
    const teks = [
      'BENGKEL JAYA MOTOR',
      'TGL 22/12/2026',
      'NO NOTA: INV-2026-12',
      'ODOMETER 12.500 KM',
      '1 x OLI MESIN 10W30 45.000',
      'KAMPAS REM DEPAN 60.000',
      'TOTAL 105.000',
    ].join('\n');
    const hasil = parseReceiptText(teks, kategori);
    expect(hasil.fields.tanggal).toBe('2026-12-22');
    expect(hasil.fields.bengkel).toBe('BENGKEL JAYA MOTOR');
    expect(hasil.fields.no_nota).toBe('INV-2026-12');
    expect(hasil.fields.odometer).toBe('12500');
    expect(hasil.fields.total_nota).toBe(105000);
    expect(hasil.items).toHaveLength(2);
    expect(hasil.items[0]).toMatchObject({ nama_item: 'OLI MESIN 10W30', qty: 1, harga_satuan: 45000, kategori_id: 'KTG-01' });
    expect(hasil.items[1]).toMatchObject({ kategori_id: 'KTG-02', harga_satuan: 60000 });
    expect(hasil.subtotal_item).toBe(105000);
    expect(hasil.total_cocok).toBe(true);
  });

  it('mengosongkan hasil bila teks kosong dan menandai total tidak cocok', () => {
    const kosong = parseReceiptText('', kategori);
    expect(kosong.fields.total_nota).toBeNull();
    expect(kosong.items).toEqual([]);
    expect(kosong.total_cocok).toBe(false);

    const beda = parseReceiptText('TOTAL 150.000\nOLI MESIN 45.000', kategori);
    expect(beda.fields.total_nota).toBe(150000);
    expect(beda.subtotal_item).toBe(45000);
    expect(beda.total_cocok).toBe(false);
  });

  it('tidak menyarankan kategori yang tidak aktif', () => {
    const hasil = parseReceiptText('FILTER UDARA 35.000', kategori);
    expect(hasil.items[0].kategori_id).toBe('');
  });

  it('mengurai hasil OCR nota bengkel 2-baris dengan bengkel di bawah dan harga pakai tanda hubung', () => {
    const teks = [
      '________________',
      'NOTA NO. BANYAKNYA',
      'NAMA BARANG',
      'Tuan',
      'Toko',
      '12/0-',
      '25',
      'D2458 DY',
      'Kharisma',
      'HARGA',
      'JUMLAH',
      'Firodo Grand ENR',
      '40.000',
      'karet step bik',
      '40-000',
      'karet ir kharisma Arm',
      '30-000',
      'Laher 6203 nks.',
      '13.000',
      'Pse Laher',
      '15.000',
      '13800',
      'ANUGERAH AGUNG MOTOR',
      'J. Ibu Ganirah No. 35 Handa Terima.222.466.812',
      'Jumlah Rp.',
      'Hormat kami,.',
    ].join('\n');
    const hasil = parseReceiptText(teks, kategori);
    expect(hasil.fields.bengkel).toBe('ANUGERAH AGUNG MOTOR');
    expect(hasil.fields.no_nota).toBe('');
    expect(hasil.items).toHaveLength(5);
    expect(hasil.items[0]).toMatchObject({ nama_item: 'Firodo Grand ENR', harga_satuan: 40000, kategori_id: 'KTG-02' });
    expect(hasil.items[1]).toMatchObject({ nama_item: 'karet step bik', harga_satuan: 40000 });
    expect(hasil.items[2]).toMatchObject({ nama_item: 'karet ir kharisma Arm', harga_satuan: 30000 });
    expect(hasil.items[3]).toMatchObject({ nama_item: 'Laher 6203 nks', harga_satuan: 13000 });
    expect(hasil.items[4]).toMatchObject({ nama_item: 'Pse Laher', harga_satuan: 15000 });
    expect(hasil.subtotal_item).toBe(138000);
  });

  it('menyarankan kategori yang sesuai termasuk Jasa sebelum Kaki-kaki dan fallback Lainnya', () => {
    const lengkap = [
      ...kategori,
      { kategori_id: 'KTG-07', nama: 'Kaki-kaki', berlaku_untuk: 'Keduanya', status: 'Aktif' },
      { kategori_id: 'KTG-15', nama: 'Aksesoris', berlaku_untuk: 'Keduanya', status: 'Aktif' },
      { kategori_id: 'KTG-17', nama: 'Jasa', berlaku_untuk: 'Keduanya', status: 'Aktif' },
      { kategori_id: 'KTG-18', nama: 'Lainnya', berlaku_untuk: 'Keduanya', status: 'Aktif' },
    ];
    const teks = [
      'Firodo Grand ENR',
      '40.000',
      'karet step bik',
      '40-000',
      'karet ir kharisma Arm',
      '30-000',
      'Laher 6203 nks.',
      '13.000',
      'Pse Laher',
      '15.000',
    ].join('\n');
    const hasil = parseReceiptText(teks, lengkap);
    expect(hasil.items.map((it) => it.kategori_id)).toEqual([
      'KTG-02', // Rem (Firodo)
      'KTG-15', // Aksesoris (karet step)
      'KTG-18', // Lainnya (tidak ada kata kunci cocok)
      'KTG-07', // Kaki-kaki (Laher)
      'KTG-17', // Jasa (Pse Laher)
    ]);
  });

  it('mengurai struk SPBU dengan benar tanpa salah baca nomor SPBU sebagai nominal', () => {
    const teks = [
      'SPBU 54.612.45',
      'Ruas Tol Sby-Porong Km.26 A',
      'TELP. 031-896.7777',
      'Selasa, 31 Desember 2013',
      'Jam : 15:12:25',
      'Nomor Selang : 1A',
      'Nomor Nota : 26718',
      'Jenis BBM : Premium',
      'Liter : 8,40',
      'Harga/liter : Rp. 6.500',
      'Total : Rp. 54.600',
    ].join('\n');
    const hasil = parseReceiptText(teks, kategori) as any;
    expect(hasil.fields.bengkel).toBe('SPBU 54.612.45');
    expect(hasil.fields.tanggal).toBe('2013-12-31');
    expect(hasil.fields.no_nota).toBe('26718');
    expect(hasil.fields.total_nota).toBe(54600);
    expect(hasil.fields.harga_per_liter).toBe(6500);
    expect(hasil.fields.liter).toBe(8.4);
    expect(hasil.fields.jenis_bbm).toBe('Premium');
  });

  it('mengurai JSON hasil Gemini Vision OCR termasuk saran kategori', () => {
    const jsonGemini = JSON.stringify({
      __gemini: true,
      tanggal: '2026-10-29',
      bengkel: "EDDIE'S SERVICE STATION",
      no_nota: '',
      odometer: '',
      total_nota: 505000,
      items: [
        { nama_item: 'Oli mesin', qty: 1, satuan: 'pcs', harga_satuan: 240000 },
        { nama_item: '1 1/2 liter oli gardan', qty: 1, satuan: 'pcs', harga_satuan: 90000 },
      ],
    });
    const hasil = parseReceiptText(jsonGemini, kategori);
    expect(hasil.fields.tanggal).toBe('2026-10-29');
    expect(hasil.fields.bengkel).toBe("EDDIE'S SERVICE STATION");
    expect(hasil.fields.total_nota).toBe(505000);
    expect(hasil.items).toHaveLength(2);
    expect(hasil.items[0].kategori_id).toBe('KTG-01');
  });

  it('menormalkan qty menjadi 1 jika harga_satuan sudah berupa total baris dan cocok dengan total_nota', () => {
    const jsonGemini = JSON.stringify({
      __gemini: true,
      tanggal: '2026-10-29',
      bengkel: "EDDIE'S SERVICE STATION",
      total_nota: 505000,
      items: [
        { nama_item: 'Item 1', qty: 1, satuan: 'pcs', harga_satuan: 240000 },
        { nama_item: '1 1/2 liter ...', qty: 2, satuan: 'pcs', harga_satuan: 90000 },
        { nama_item: '2 liter ...', qty: 2, satuan: 'pcs', harga_satuan: 130000 },
        { nama_item: 'Item 4', qty: 1, satuan: 'pcs', harga_satuan: 45000 },
      ],
    });
    const hasil = parseReceiptText(jsonGemini, kategori);
    expect(hasil.subtotal_item).toBe(505000);
    expect(hasil.total_cocok).toBe(true);
    expect(hasil.items.every((it) => it.qty === 1)).toBe(true);
  });
});
