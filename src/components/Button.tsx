import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

type Varian = 'primary' | 'secondary' | 'danger' | 'ghost';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  varian?: Varian;
  ukuran?: 'normal' | 'small';
  penuh?: boolean;
  ikon?: boolean;
  children: ReactNode;
}

export function Button({
  varian = 'primary',
  ukuran = 'normal',
  penuh = false,
  ikon = false,
  className = '',
  type = 'button',
  ...lain
}: Props) {
  const kelas = [
    styles.button,
    styles[varian],
    ukuran === 'small' ? styles.small : '',
    penuh ? styles.full : '',
    ikon ? styles.icon : '',
    className,
  ].filter(Boolean).join(' ');
  return <button type={type} className={kelas} {...lain} />;
}
