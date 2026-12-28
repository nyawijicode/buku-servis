import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';
import styles from './States.module.css';

export function EmptyState({
  judul, keterangan, aksi,
}: { judul: string; keterangan?: string; aksi?: ReactNode }) {
  return (
    <div className={styles.wadah}>
      <h2 className={styles.judul}>{judul}</h2>
      {keterangan && <p className={styles.keterangan}>{keterangan}</p>}
      {aksi}
    </div>
  );
}

export function ErrorState({ pesan, padaUlang }: { pesan: string; padaUlang?: () => void }) {
  return (
    <div className={styles.wadah} role="alert">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <AlertCircle size={18} color="var(--danger)" aria-hidden="true" />
        <h2 className={styles.judul}>Belum bisa memuat data</h2>
      </div>
      <p className={styles.keterangan}>{pesan}</p>
      {padaUlang && <Button varian="secondary" onClick={padaUlang}>Coba lagi</Button>}
    </div>
  );
}

export function SkeletonList({ jumlah = 5 }: { jumlah?: number }) {
  return (
    <div aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: jumlah }, (_, i) => (
        <div className={styles.baris} key={i}>
          <div className={`skeleton ${styles.skeleton} ${styles.pendek}`} />
          <div className={`skeleton ${styles.skeleton} ${styles.pendek}`} />
          <div className={`skeleton ${styles.skeleton} ${styles.panjang}`} />
          <div className={`skeleton ${styles.skeleton} ${styles.pendek}`} />
          <div className={`skeleton ${styles.skeleton} ${styles.pendek}`} />
        </div>
      ))}
    </div>
  );
}
