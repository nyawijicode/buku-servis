import { useEffect, useRef, useState } from 'react';
import { RotateCw, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { Draggable, gsap, reducedMotion, useGSAP } from '../../lib/motion';
import styles from './PhotoViewer.module.css';

export function PhotoViewer({ src, alt = 'Foto nota' }: { src: string; alt?: string }) {
  const wadahRef = useRef<HTMLDivElement>(null);
  const gambarRef = useRef<HTMLDivElement>(null);
  const [skala, setSkala] = useState(1);
  const [putar, setPutar] = useState(0);
  const jarakRef = useRef(0);
  const skalaAwalRef = useRef(1);

  const ubahSkala = (nilai: number) => setSkala(Math.min(4, Math.max(1, Math.round(nilai * 100) / 100)));
  const reset = () => {
    setSkala(1);
    setPutar(0);
    if (gambarRef.current) gsap.set(gambarRef.current, { x: 0, y: 0 });
  };

  useEffect(() => {
    const el = wadahRef.current;
    if (!el) return;
    const padaRoda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && skala === 1) return;
      e.preventDefault();
      ubahSkala(skala + (e.deltaY < 0 ? 0.25 : -0.25));
    };
    el.addEventListener('wheel', padaRoda, { passive: false });
    return () => el.removeEventListener('wheel', padaRoda);
  }, [skala]);

  useGSAP(() => {
    if (!gambarRef.current || !wadahRef.current) return;
    if (skala <= 1 || reducedMotion()) {
      gsap.set(gambarRef.current, { x: 0, y: 0 });
      return;
    }
    const draggable = Draggable.create(gambarRef.current, {
      type: 'x,y',
      bounds: wadahRef.current,
      cursor: 'grab',
      activeCursor: 'grabbing',
    })[0];
    return () => draggable.kill();
  }, { scope: wadahRef, dependencies: [skala] });

  const jarakSentuh = (e: React.TouchEvent) => {
    const a = e.touches[0];
    const b = e.touches[1];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  return (
    <div className={styles.wadah} ref={wadahRef}>
      <div
        className={styles.kanvas}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            jarakRef.current = jarakSentuh(e);
            skalaAwalRef.current = skala;
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && jarakRef.current > 0) {
            e.preventDefault();
            ubahSkala(skalaAwalRef.current * (jarakSentuh(e) / jarakRef.current));
          }
        }}
        onTouchEnd={() => { jarakRef.current = 0; }}
      >
        <div ref={gambarRef} className={styles.pembungkus}>
          <img
            className={styles.gambar}
            src={src}
            alt={alt}
            draggable={false}
            style={{
              transform: `rotate(${putar}deg) scale(${skala})`,
              touchAction: skala > 1 ? 'none' : 'pan-y',
            }}
          />
        </div>
      </div>
      <div className={styles.kontrol} role="group" aria-label="Kontrol foto nota">
        <button className={styles.tombol} onClick={() => ubahSkala(skala - 0.25)} aria-label="Perkecil foto" disabled={skala <= 1}>
          <ZoomOut size={18} />
        </button>
        <button className={styles.tombol} onClick={() => ubahSkala(skala + 0.25)} aria-label="Perbesar foto" disabled={skala >= 4}>
          <ZoomIn size={18} />
        </button>
        <button className={styles.tombol} onClick={() => setPutar((p) => (p + 90) % 360)} aria-label="Putar foto">
          <RotateCw size={18} />
        </button>
        <button className={styles.tombol} onClick={reset} aria-label="Atur ulang tampilan foto">
          <Maximize2 size={18} />
        </button>
      </div>
    </div>
  );
}
