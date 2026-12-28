import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { formatMoneyInput, parseMoneyInput } from '../lib/format';
import styles from './Field.module.css';

interface FieldProps {
  label: string;
  htmlFor?: string;
  wajib?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, wajib, error, hint, children }: FieldProps) {
  return (
    <div className={styles.field}>
      <label className={`${styles.label} ${wajib ? styles.wajib : ''}`} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <span className={styles.hint}>{hint}</span>}
      {error && <span className={styles.error} role="alert">{error}</span>}
    </div>
  );
}

export function TextInput({ id, className = '', ...lain }: InputHTMLAttributes<HTMLInputElement>) {
  return <input id={id} className={`${styles.control} ${className}`} {...lain} />;
}

export function SelectInput({ id, className = '', children, ...lain }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select id={id} className={`${styles.control} ${className}`} {...lain}>
      {children}
    </select>
  );
}

export function TextArea({ id, className = '', ...lain }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea id={id} className={`${styles.control} ${className}`} {...lain} />;
}

interface MoneyInputProps {
  id?: string;
  nilai: number;
  padaUbah: (nilai: number) => void;
  onBlur?: () => void;
  disabled?: boolean;
  placeholder?: string;
  'aria-label'?: string;
}

export function MoneyInput({
  id, nilai, padaUbah, onBlur, disabled, placeholder, ...lain
}: MoneyInputProps) {
  return (
    <div className={styles.moneyWrap}>
      <span className={styles.moneyPrefix} aria-hidden="true">Rp</span>
      <input
        id={id}
        className={styles.moneyInput}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formatMoneyInput(nilai)}
        onChange={(e) => padaUbah(parseMoneyInput(e.target.value))}
        onBlur={onBlur}
        disabled={disabled}
        placeholder={placeholder}
        {...lain}
      />
    </div>
  );
}

export function Peringatan({ children }: { children: ReactNode }) {
  return <div className={styles.peringatan} role="status">{children}</div>;
}
