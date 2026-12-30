import { useEffect, useRef, useState } from 'react';
import { Camera, Paperclip, Trash2 } from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/Dialog';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { siapkanFotoNota } from '../../lib/image';
import type { UploadReceiptResult } from '../../lib/types';
import styles from './ReceiptAttach.module.css';

interface Props {
  notaId: string;
  namaFile: string;
  padaUbah: (notaId: string, namaFile: string) => void;
  nonaktif?: boolean;
}

export function ReceiptAttach({ notaId, namaFile, padaUbah, nonaktif }: Props) {
  const galeriRef = useRef<HTMLInputElement>(null);
  const kameraRef = useRef<HTMLInputElement>(null);
  const [pratinjau, setPratinjau] = useState('');
  const [konfirmasiGanti, setKonfirmasiGanti] = useState<'galeri' | 'kamera' | null>(null);
  const [memuat, setMuat] = useState(false);
  const pratinjauRef = useRef('');
  const { tampil } = pakaiToast();

  useEffect(() => () => {
    if (pratinjauRef.current) URL.revokeObjectURL(pratinjauRef.current);
  }, []);

  useEffect(() => {
    if (!notaId) {
      setPratinjau('');
      if (pratinjauRef.current) URL.revokeObjectURL(pratinjauRef.current);
      pratinjauRef.current = '';
    }
  }, [notaId]);

  const pilih = (sumber: 'galeri' | 'kamera') => {
    if (sumber === 'galeri') galeriRef.current?.click();
    else kameraRef.current?.click();
  };

  const proses = async (file?: File) => {
    if (!file) return;
    setMuat(true);
    if (pratinjauRef.current) URL.revokeObjectURL(pratinjauRef.current);
    pratinjauRef.current = URL.createObjectURL(file);
    setPratinjau(pratinjauRef.current);
    try {
      const siap = await siapkanFotoNota(file);
      const hasil = await rpc<UploadReceiptResult>('receipts.upload', {
        nama_file: siap.name,
        mime_type: siap.mimeType,
        data_base64: siap.base64,
        skip_ocr: true,
      });
      if (notaId) {
        await rpc('receipts.discard', { nota_id: notaId }).catch(() => {});
      }
      padaUbah(hasil.nota.nota_id, hasil.nota.nama_file);
      tampil('Foto nota dilampirkan.', 'sukses');
    } catch (err) {
      setPratinjau('');
      if (pratinjauRef.current) URL.revokeObjectURL(pratinjauRef.current);
      pratinjauRef.current = '';
      tampil(err instanceof ApiError ? err.message : 'Gagal melampirkan foto nota.', 'error');
    } finally {
      setMuat(false);
      if (galeriRef.current) galeriRef.current.value = '';
      if (kameraRef.current) kameraRef.current.value = '';
    }
  };

  const hapus = async () => {
    if (!notaId) return;
    setMuat(true);
    try {
      await rpc('receipts.discard', { nota_id: notaId });
      padaUbah('', '');
      tampil('Lampiran foto dihapus.', 'sukses');
    } catch (err) {
      tampil(err instanceof ApiError ? err.message : 'Gagal menghapus lampiran.', 'error');
    } finally {
      setMuat(false);
    }
  };

  return (
    <div className={styles.wadah}>
      <div className={styles.judul}>Foto nota (opsional)</div>
      {!notaId ? (
        <>
          <div className={styles.aksi}>
            <Button varian="secondary" ukuran="small" disabled={nonaktif || memuat} onClick={() => pilih('galeri')}>
              <Paperclip size={15} aria-hidden="true" /> Lampirkan foto nota
            </Button>
            <Button varian="ghost" ukuran="small" disabled={nonaktif || memuat} onClick={() => pilih('kamera')}>
              <Camera size={15} aria-hidden="true" /> Ambil foto
            </Button>
          </div>
          <span className={styles.keterangan}>Foto dilampirkan tanpa dibaca OCR; isian form tidak diubah.</span>
        </>
      ) : (
        <div className={styles.pratinjau}>
          {pratinjau
            ? <img className={styles.gambar} src={pratinjau} alt="Pratinjau foto nota" />
            : <Paperclip size={22} aria-hidden="true" color="var(--primary)" />}
          <span className={styles.nama}>{namaFile || 'Foto nota terlampir'}</span>
          <Button varian="secondary" ukuran="small" disabled={nonaktif || memuat} onClick={() => setKonfirmasiGanti('galeri')}>
            Ganti foto
          </Button>
          <Button varian="ghost" ukuran="small" disabled={nonaktif || memuat} onClick={() => setKonfirmasiGanti('kamera')}>
            <Camera size={15} aria-hidden="true" /> Ambil foto
          </Button>
          <Button varian="ghost" ukuran="small" disabled={nonaktif || memuat} onClick={hapus} aria-label="Hapus lampiran foto">
            <Trash2 size={16} aria-hidden="true" />
          </Button>
        </div>
      )}
      {memuat && <span className={styles.keterangan} role="status">Mengunggah foto…</span>}

      <input
        ref={galeriRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="srOnly"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => proses(e.target.files?.[0])}
      />
      <input
        ref={kameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="srOnly"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => proses(e.target.files?.[0])}
      />

      <ConfirmDialog
        buka={konfirmasiGanti !== null}
        judul="Ganti foto nota"
        pesan="Foto nota yang terlampir akan diganti dengan foto baru. Lanjutkan?"
        labelKonfirmasi="Pilih foto baru"
        varian="primary"
        saatTutup={() => setKonfirmasiGanti(null)}
        saatKonfirmasi={() => {
          const sumber = konfirmasiGanti || 'galeri';
          setKonfirmasiGanti(null);
          pilih(sumber);
        }}
      />
    </div>
  );
}
