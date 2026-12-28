import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Draggable, gsap, reducedMotion, useGSAP } from '../lib/motion';
import styles from './Sheet.module.css';

interface Props {
  buka: boolean;
  judul: string;
  saatTutup: () => void;
  children: ReactNode;
}

export function Sheet({ buka, judul, saatTutup, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const tutupRef = useRef(saatTutup);
  tutupRef.current = saatTutup;

  useGSAP(() => {
    if (!buka || !ref.current) return;
    const latar = ref.current.querySelector('[data-latar]');
    const panel = ref.current.querySelector('[data-panel]');
    const gagang = ref.current.querySelector('[data-gagang]');
    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      if (reducedMotion()) {
        gsap.set(latar, { opacity: 1 });
        gsap.set(panel, { x: 0, y: 0, opacity: 1 });
      } else {
        gsap.fromTo(latar, { opacity: 0 }, { opacity: 1, duration: 0.24 });
        gsap.fromTo(panel, { x: 440 }, { x: 0, duration: 0.24 });
      }
    });

    mm.add('(max-width: 1023px)', () => {
      if (reducedMotion()) {
        gsap.set(latar, { opacity: 1 });
        gsap.set(panel, { x: 0, y: 0, opacity: 1 });
        return;
      }
      gsap.fromTo(latar, { opacity: 0 }, { opacity: 1, duration: 0.24 });
      gsap.fromTo(panel, { y: '100%' }, { y: 0, duration: 0.24 });

      const draggable = Draggable.create(panel, {
        type: 'y',
        trigger: gagang,
        bounds: { minY: 0, maxY: window.innerHeight },
        onRelease() {
          const tinggi = (panel as HTMLElement).clientHeight;
          if (this.y > tinggi * 0.3) tutupRef.current();
          else gsap.to(panel, { y: 0, duration: 0.2 });
        },
      })[0];
      return () => draggable.kill();
    });

    return () => mm.revert();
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
      <div className={styles.latar} data-latar onMouseDown={(e) => { if (e.target === e.currentTarget) saatTutup(); }} />
      <section className={styles.sheet} data-panel role="dialog" aria-modal="true" aria-label={judul}>
        <div className={styles.gagang} data-gagang aria-hidden="true" />
        <div className={styles.header}>
          <h2 className={styles.judul}>{judul}</h2>
          <button className={styles.tutup} onClick={saatTutup} aria-label="Tutup panel">
            <X size={20} />
          </button>
        </div>
        <div className={styles.isi}>{children}</div>
      </section>
    </div>
  );
}
