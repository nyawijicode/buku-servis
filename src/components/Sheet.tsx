import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import styles from './Sheet.module.css';

interface Props {
  buka: boolean;
  judul: string;
  saatTutup: () => void;
  children: ReactNode;
}

export function Sheet({ buka, judul, saatTutup, children }: Props) {
  const sentuhAwalY = useRef<number | null>(null);

  useEffect(() => {
    if (!buka) return;
    const padaTombol = (e: KeyboardEvent) => { if (e.key === 'Escape') saatTutup(); };
    window.addEventListener('keydown', padaTombol);
    return () => window.removeEventListener('keydown', padaTombol);
  }, [buka, saatTutup]);

  if (!buka) return null;

  return createPortal(
    <div>
      <div
        className={styles.latar}
        data-latar
        onMouseDown={(e) => { if (e.target === e.currentTarget) saatTutup(); }}
      />
      <section className={styles.sheet} data-panel role="dialog" aria-modal="true" aria-label={judul}>
        <div
          className={styles.gagang}
          data-gagang
          aria-hidden="true"
          onTouchStart={(e) => { sentuhAwalY.current = e.touches[0]?.clientY ?? null; }}
          onTouchEnd={(e) => {
            const awal = sentuhAwalY.current;
            sentuhAwalY.current = null;
            const akhir = e.changedTouches[0]?.clientY;
            if (awal !== null && akhir !== undefined && akhir - awal > 70) {
              saatTutup();
            }
          }}
        />
        <div className={styles.header}>
          <h2 className={styles.judul}>{judul}</h2>
          <button type="button" className={styles.tutup} onClick={saatTutup} aria-label="Tutup panel">
            <X size={20} />
          </button>
        </div>
        <div className={styles.isi}>{children}</div>
      </section>
    </div>,
    document.body
  );
}
