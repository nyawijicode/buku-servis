import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Draggable, gsap, reducedMotion } from '../lib/motion';
import styles from './Sheet.module.css';

interface Props {
  buka: boolean;
  judul: string;
  saatTutup: () => void;
  children: ReactNode;
}

export function Sheet({ buka, judul, saatTutup, children }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const gagangRef = useRef<HTMLDivElement>(null);
  const tutupRef = useRef(saatTutup);
  tutupRef.current = saatTutup;

  useEffect(() => {
    if (!buka || reducedMotion()) return;
    if (window.innerWidth >= 1024 || !panelRef.current || !gagangRef.current) return;
    const panel = panelRef.current;
    const draggable = Draggable.create(panel, {
      type: 'y',
      trigger: gagangRef.current,
      bounds: { minY: 0, maxY: window.innerHeight },
      onRelease() {
        if (this.y > panel.clientHeight * 0.3) tutupRef.current();
        else gsap.to(panel, { y: 0, duration: 0.2, clearProps: 'transform' });
      },
    })[0];
    return () => {
      draggable?.kill();
    };
  }, [buka]);

  useEffect(() => {
    if (!buka) return;
    const padaTombol = (e: KeyboardEvent) => { if (e.key === 'Escape') saatTutup(); };
    window.addEventListener('keydown', padaTombol);
    return () => window.removeEventListener('keydown', padaTombol);
  }, [buka, saatTutup]);

  if (!buka) return null;

  return createPortal(
    <div>
      <div className={styles.latar} data-latar onMouseDown={(e) => { if (e.target === e.currentTarget) saatTutup(); }} />
      <section ref={panelRef} className={styles.sheet} data-panel role="dialog" aria-modal="true" aria-label={judul}>
        <div ref={gagangRef} className={styles.gagang} data-gagang aria-hidden="true" />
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
