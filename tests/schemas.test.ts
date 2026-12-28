import { describe, expect, it } from 'vitest';
import { categorySchema, itemSchema, transactionSchema, vehicleSchema } from '../src/lib/schemas';

const itemSah = {
  kategori_id: 'KTG-01',
  nama_item: 'Ganti oli mesin',
  qty: 1,
  satuan: 'pcs',
  harga_satuan: 45000,
};

describe('skema validasi form', () => {
  it('menerima transaksi sah dan minimal satu item', () => {
    const hasil = transactionSchema.safeParse({
      kendaraan_id: 'KND-001',
      tanggal: '2026-12-22',
      odometer: 12500,
      bengkel: 'Bengkel Jaya',
      no_nota: 'INV-001',
      items: [itemSah],
      diskon: 0,
      biaya_lain: 5000,
      catatan: '',
    });
    expect(hasil.success).toBe(true);
    expect(transactionSchema.safeParse({ ...(hasil.data || {}), items: [] }).success).toBe(false);
  });

  it('menolak item dengan jumlah atau harga tidak sah', () => {
    expect(itemSchema.safeParse({ ...itemSah, qty: 0 }).success).toBe(false);
    expect(itemSchema.safeParse({ ...itemSah, qty: 1.5 }).success).toBe(false);
    expect(itemSchema.safeParse({ ...itemSah, harga_satuan: -1 }).success).toBe(false);
    expect(itemSchema.safeParse({ ...itemSah, nama_item: '   ' }).success).toBe(false);
  });

  it('memvalidasi unit kendaraan dan kategori', () => {
    const unit = {
      jenis: 'Motor',
      nama_unit: 'Beat',
      merek: 'Honda',
      model: 'Beat Street',
      tahun: '2024',
      plat_nomor: 'B 1234 ABC',
      odometer_terakhir: 12000,
      catatan: '',
    };
    expect(vehicleSchema.safeParse(unit).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...unit, tahun: '24' }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...unit, jenis: 'Truk' }).success).toBe(false);
    expect(categorySchema.safeParse({ nama: 'Rem', berlaku_untuk: 'Keduanya', status: 'Aktif' }).success).toBe(true);
    expect(categorySchema.safeParse({ nama: 'Rem', berlaku_untuk: 'Semua', status: 'Aktif' }).success).toBe(false);
  });
});
