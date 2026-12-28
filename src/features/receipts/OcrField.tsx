import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import styles from './OcrField.module.css';

interface Props {
  kunci: string;
  label: string;
  belum: boolean;
  padaPeriksa: (kunci: string) => void;
  error?: string;
  children: ReactNode;
}

export function OcrField({ kunci, label, belum, padaPeriksa, error, children }: Props) {
  return (
    <div className={`${styles.wrap} ${belum ? styles.wrapBelum : ''}`} data-field={kunci}>
      {belum && <span className={styles.garis} data-garis={kunci} aria-hidden="true" />}
      <div className={styles.kepala}>
        <span className={styles.label}>{label}</span>
        {belum && (
          <button
            type="button"
            className={styles.centang}
            onClick={() => padaPeriksa(kunci)}
            aria-label={`Tandai ${label} sudah diperiksa`}
            title="Klik untuk menandai sudah diperiksa"
          >
            <span>Perlu dicek</span>
            <Check size={12} aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
      {error && <span className={styles.error} role="alert">{error}</span>}
    </div>
  );
}
