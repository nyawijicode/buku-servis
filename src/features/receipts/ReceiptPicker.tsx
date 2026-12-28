import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Upload } from 'lucide-react';
import { Button } from '../../components/Button';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { siapkanFotoNota } from '../../lib/image';
import type { UploadReceiptResult } from '../../lib/types';
import styles from './ReceiptPicker.module.css';

interface Props {
  padaSelesai: (hasil: UploadReceiptResult) => void;
}

export function ReceiptPicker({ padaSelesai }: Props) {
  const galeriRef = useRef<HTMLInputElement>(null);
  const kameraRef = useRef<HTMLInputElement>(null);
  const [pratinjau, setPratinjau] = useState('');
  const [memuat, setMuat] = useState(false);
  const [seretAktif, setSeretAktif] = useState(false);
  const [pesanError, setPesanError] = useState('');
  const urlRef = useRef('');
  const { tampil } = pakaiToast();

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const proses = async (file?: File) => {
    if (!file || memuat) return;
    setPesanError('');
    setMuat(true);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    setPratinjau(url);
    try {
      const siap = await siapkanFotoNota(file);
      const hasil = await rpc<UploadReceiptResult>('receipts.upload', {
        nama_file: siap.name,
        mime_type: siap.mimeType,
        data_base64: siap.base64,
        skip_ocr: false,
      });
      padaSelesai(hasil);
    } catch (err) {
      const pesan = err instanceof ApiError ? err.message : 'Gagal mengunggah foto nota.';
      setPesanError(pesan);
      tampil(pesan, 'error');
    } finally {
      setMuat(false);
      if (galeriRef.current) galeriRef.current.value = '';
      if (kameraRef.current) kameraRef.current.value = '';
    }
  };

  return (
    <div className={styles.wadah}>
      <div className={styles.tombol}>
        <Button onClick={() => galeriRef.current?.click()} disabled={memuat}>
          <ImageIcon size={18} aria-hidden="true" /> Pilih dari galeri
        </Button>
        <Button varian="secondary" onClick={() => kameraRef.current?.click()} disabled={memuat}>
          <Camera size={18} aria-hidden="true" /> Ambil foto
        </Button>
      </div>

      <div
        className={`${styles.seret} ${seretAktif ? styles.seretAktif : ''}`}
        onDragOver={(e) => { e.preventDefault(); setSeretAktif(true); }}
        onDragLeave={() => setSeretAktif(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSeretAktif(false);
          proses(e.dataTransfer.files?.[0]);
        }}
      >
        <Upload size={22} aria-hidden="true" />
        <p className={styles.petunjuk}>Atau seret foto nota ke sini (JPG, PNG, WEBP)</p>
      </div>

      {pratinjau && (
        <div className={styles.pratinjau}>
          <div className={`${styles.gambarWrap} ${memuat ? styles.pindai : ''}`}>
            <img className={styles.gambar} src={pratinjau} alt="Pratinjau foto nota" />
          </div>
          <div className={styles.status} role="status">
            {memuat ? 'Membaca nota…' : pesanError || 'Foto siap diproses.'}
          </div>
          <div className={styles.aksi}>
            <Button varian="secondary" ukuran="small" disabled={memuat} onClick={() => galeriRef.current?.click()}>
              Ganti foto
            </Button>
            <Button varian="ghost" ukuran="small" disabled={memuat} onClick={() => {
              setPratinjau('');
              if (urlRef.current) URL.revokeObjectURL(urlRef.current);
              urlRef.current = '';
            }}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {!pratinjau && (
        <p className={styles.keterangan}>
          Tanggal transaksi diambil dari isi nota, bukan dari tanggal file. Hasil baca tetap harus Anda periksa sebelum disimpan.
        </p>
      )}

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
    </div>
  );
}
