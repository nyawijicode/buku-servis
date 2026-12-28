import styles from './ChipPlat.module.css';

export function ChipPlat({ plat }: { plat: string }) {
  return <span className={styles.chip}>{plat || '—'}</span>;
}
