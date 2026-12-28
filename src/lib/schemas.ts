import { z } from 'zod';

const angka = (pesan: string) => z.number({ error: pesan });

export const itemSchema = z.object({
  kategori_id: z.string().min(1, 'Pilih kategori'),
  nama_item: z.string().trim().min(1, 'Nama item wajib diisi').max(120),
  qty: angka('Jumlah harus angka bulat').int('Jumlah harus angka bulat').min(1, 'Minimal 1').max(9999),
  satuan: z.string().trim().min(1).max(20),
  harga_satuan: angka('Harga harus angka').min(0, 'Harga tidak boleh negatif').max(999999999),
});

export const transactionSchema = z.object({
  kendaraan_id: z.string().min(1, 'Pilih unit kendaraan'),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal wajib diisi'),
  odometer: angka('Odometer harus angka bulat').int('Odometer harus angka bulat').min(0).max(9999999),
  bengkel: z.string().max(120),
  no_nota: z.string().max(40),
  items: z.array(itemSchema).min(1, 'Minimal 1 item perawatan'),
  diskon: angka('Diskon harus angka').min(0).max(999999999),
  biaya_lain: angka('Biaya lain harus angka').min(0).max(999999999),
  catatan: z.string().max(500),
  nota_id: z.string().optional(),
});

export type FormTransaksi = z.infer<typeof transactionSchema>;

export const vehicleSchema = z.object({
  jenis: z.enum(['Motor', 'Mobil']),
  nama_unit: z.string().trim().min(1, 'Nama unit wajib diisi').max(80),
  merek: z.string().max(60),
  model: z.string().max(60),
  tahun: z.string().regex(/^\d{4}$/, 'Tahun harus 4 angka'),
  plat_nomor: z.string().trim().min(1, 'Plat nomor wajib diisi').max(20),
  odometer_terakhir: angka('Odometer harus angka bulat').int('Odometer harus angka bulat').min(0).max(9999999),
  catatan: z.string().max(500),
});

export type FormUnit = z.infer<typeof vehicleSchema>;

export const categorySchema = z.object({
  nama: z.string().trim().min(1, 'Nama kategori wajib diisi').max(80),
  berlaku_untuk: z.enum(['Motor', 'Mobil', 'Keduanya']),
  status: z.enum(['Aktif', 'Tidak Aktif']),
});

export type FormKategori = z.infer<typeof categorySchema>;
