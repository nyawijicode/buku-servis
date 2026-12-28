import { useEffect, useRef } from 'react';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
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
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (!buka || !ref.current) return;
    const latar = ref.current.querySelector('[data-latar]');
    const panel = ref.current.querySelector('[data-panel]');
    if (reducedMotion()) {
      gsap.set([latar, panel], { opacity: 1, scale: 1 });
    } else {
      gsap.fromTo(latar, { opacity: 0 }, { opacity: 1, duration: 0.18 });
      gsap.fromTo(panel, { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: 0.2 });
    }
  }, { scope: ref, dependencies: [buka] });

  useEffect(() => {
    if (!buka) return;
    const padaTombol = (e: KeyboardEvent) => { if (e.key === 'Escape') saatTutup(); };
    window.addEventListener('keydown', padaTombol);
    return () => window.removeEventListener('keydown', padaTombol);
  }, [buka, saatTutup]);

  if (!buka) return null;

  return (
    <div ref={ref}>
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
      </div>
    </div>
  );
}
