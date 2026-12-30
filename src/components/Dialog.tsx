import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';
import styles from './Dialog.module.css';

interface ConfirmProps {
  buka: boolean;
  judul: string;
  pesan: string;
  labelKonfirmasi: string;
  varian?: 'danger' | 'primary';
  memuat?: boolean;
  saatKonfirmasi: () => void;
  saatTutup: () => void;
}

export function ConfirmDialog({
  buka, judul, pesan, labelKonfirmasi, varian = 'danger', memuat = false,
  saatKonfirmasi, saatTutup,
}: ConfirmProps) {
  useEffect(() => {
    if (!buka) return;
    const padaTombol = (e: KeyboardEvent) => { if (e.key === 'Escape') saatTutup(); };
    window.addEventListener('keydown', padaTombol);
    return () => window.removeEventListener('keydown', padaTombol);
  }, [buka, saatTutup]);

  if (!buka) return null;

  return createPortal(
    <div className={styles.latar} data-latar onMouseDown={(e) => { if (e.target === e.currentTarget) saatTutup(); }}>
      <div className={styles.panel} data-panel role="dialog" aria-modal="true" aria-labelledby="dialog-judul">
        <h2 id="dialog-judul" className={styles.judul}>{judul}</h2>
        <p className={styles.pesan}>{pesan}</p>
        <div className={styles.aksi}>
          <Button varian="secondary" onClick={saatTutup} disabled={memuat}>Batal</Button>
          <Button varian={varian} onClick={saatKonfirmasi} disabled={memuat}>
            {memuat ? 'Memproses…' : labelKonfirmasi}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
