export type Role = 'admin' | 'operator';
export type JenisKendaraan = 'Motor' | 'Mobil';
export type StatusAktif = 'Aktif' | 'Tidak Aktif';

export interface User {
  user_id: string;
  username: string;
  nama: string;
  role: Role;
}

export interface AuthMe {
  user: User;
  appName: string;
}

export interface Vehicle {
  kendaraan_id: string;
  jenis: JenisKendaraan;
  nama_unit: string;
  merek: string;
  model: string;
  tahun: string;
  plat_nomor: string;
  odometer_terakhir: number;
  status: StatusAktif;
  catatan: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  kategori_id: string;
  nama: string;
  berlaku_untuk: 'Motor' | 'Mobil' | 'Keduanya';
  status: StatusAktif;
}

export interface TransactionItem {
  detail_id?: string;
  kategori_id: string;
  nama_item: string;
  qty: number;
  satuan: string;
  harga_satuan: number;
  subtotal: number;
}

export interface Transaction {
  transaksi_id: string;
  kendaraan_id: string;
  plat_nomor: string;
  nama_unit: string;
  jenis: JenisKendaraan;
  tanggal: string;
  odometer: number;
  bengkel: string;
  no_nota: string;
  subtotal: number;
  diskon: number;
  biaya_lain: number;
  total: number;
  catatan: string;
  sumber: 'Manual' | 'OCR';
  nota_id: string;
  status: 'Tersimpan' | 'Dibatalkan';
  request_id: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  item_count: number;
  pekerjaan: string;
}

export interface TransactionDetail {
  transaksi: Transaction;
  items: TransactionItem[];
  kendaraan: Vehicle;
  nota: { nota_id: string; nama_file: string; ocr_status: string } | null;
  odometer_warning: boolean;
}

export interface TransactionListResult {
  items: Transaction[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ParsedReceiptItem {
  nama_item: string;
  qty: number;
  satuan: string;
  harga_satuan: number;
  kategori_id: string;
  kategori_nama: string;
}

export interface ParsedReceipt {
  fields: {
    tanggal: string;
    bengkel: string;
    no_nota: string;
    odometer: string;
    total_nota: number | null;
  };
  items: ParsedReceiptItem[];
  subtotal_item: number;
  total_cocok: boolean;
}

export interface UploadReceiptResult {
  nota: {
    nota_id: string;
    nama_file: string;
    mime_type: string;
    ukuran_byte: number;
    ocr_status: 'Berhasil' | 'Gagal' | 'Dilewati';
  };
  parsed: ParsedReceipt;
}

export interface ReceiptImageResult {
  base64: string;
  mime_type: string;
  nama_file: string;
  nota: {
    nota_id: string;
    transaksi_id: string;
    ocr_status: string;
    uploaded_at: string;
  };
  parsed: ParsedReceipt;
}

export interface SaveTransactionInput {
  request_id: string;
  transaksi_id?: string;
  kendaraan_id: string;
  tanggal: string;
  odometer: number;
  bengkel: string;
  no_nota: string;
  diskon: number;
  biaya_lain: number;
  catatan: string;
  items: TransactionItem[];
  sumber: 'Manual' | 'OCR';
  nota_id?: string;
  ocr_reviewed?: boolean;
  ocr_receipt_total?: number | null;
  ocr_total_checked?: boolean;
}

export interface SaveTransactionResult {
  transaction: TransactionDetail;
  duplicate: boolean;
  odometer_warning: boolean;
}

export interface ReportSummary {
  total_biaya: number;
  jumlah_kunjungan: number;
  per_unit: Array<{
    kendaraan_id: string;
    plat_nomor: string;
    nama_unit: string;
    jenis: string;
    total: number;
    kunjungan: number;
  }>;
  per_kategori: Array<{
    kategori_id: string;
    nama: string;
    total: number;
    qty: number;
  }>;
  periode: { dari: string; sampai: string };
  keterangan_kategori: string;
}

export interface FilterParams {
  kendaraan_ids: string[];
  dari: string;
  sampai: string;
  jenis: string;
  kategori_id: string;
}
