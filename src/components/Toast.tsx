import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import styles from './Toast.module.css';

type Jenis = 'sukses' | 'error' | 'info';
interface ItemToast {
  id: number;
  pesan: string;
  jenis: Jenis;
}

interface KonteksToast {
  tampil: (pesan: string, jenis?: Jenis) => void;
}

const ToastContext = createContext<KonteksToast | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [daftar, setDaftar] = useState<ItemToast[]>([]);
  const urut = useRef(0);

  const tutup = useCallback((id: number) => {
    setDaftar((sekarang) => sekarang.filter((t) => t.id !== id));
  }, []);

  const tampil = useCallback((pesan: string, jenis: Jenis = 'info') => {
    const id = ++urut.current;
    setDaftar((sekarang) => [...sekarang.slice(-3), { id, pesan, jenis }]);
    if (jenis !== 'error') {
      window.setTimeout(() => tutup(id), 4000);
    }
  }, [tutup]);

  return (
    <ToastContext.Provider value={{ tampil }}>
      {children}
      <div className={styles.wadah} aria-live="polite" aria-atomic="false">
        {daftar.map((t) => (
          <div key={t.id} className={`${styles.toast} ${styles[t.jenis]}`} role={t.jenis === 'error' ? 'alert' : 'status'}>
            {t.jenis === 'sukses'
              ? <CheckCircle2 size={18} color="var(--success)" aria-hidden="true" />
              : t.jenis === 'error'
                ? <AlertCircle size={18} color="var(--danger)" aria-hidden="true" />
                : null}
            <span className={styles.teks}>{t.pesan}</span>
            <button className={styles.tutup} onClick={() => tutup(t.id)} aria-label="Tutup pemberitahuan">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function pakaiToast(): KonteksToast {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('ToastProvider belum dipasang');
  return ctx;
}
