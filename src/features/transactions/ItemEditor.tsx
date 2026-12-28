import { useRef, type ReactNode } from 'react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/Button';
import { Field, MoneyInput, SelectInput, TextInput } from '../../components/Field';
import { formatRupiah } from '../../lib/format';
import { gsap, reducedMotion, useGSAP } from '../../lib/motion';
import type { FormTransaksi } from '../../lib/schemas';
import type { Category } from '../../lib/types';
import styles from './ItemEditor.module.css';

interface Props {
  form: UseFormReturn<FormTransaksi>;
  kategori: Category[];
  padaUbahItem?: () => void;
  padaUbahBidang?: (kunci: string) => void;
  renderField?: (kunci: string, label: string, error?: string, children?: ReactNode) => ReactNode;
}

export function ItemEditor({
  form, kategori, padaUbahItem, padaUbahBidang, renderField,
}: Props) {
  const bungkusField = (kunci: string, label: string, error?: string, children?: ReactNode) =>
    renderField
      ? renderField(kunci, label, error, children)
      : <Field label={label} error={error}>{children}</Field>;
  const ubah = (kunci: string, aksi: () => void) => {
    padaUbahBidang?.(kunci);
    padaUbahItem?.();
    aksi();
  };
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const wadahRef = useRef<HTMLDivElement>(null);
  const jumlahSebelumnya = useRef(fields.length);
  const { contextSafe } = useGSAP(() => {
    const bertambah = fields.length > jumlahSebelumnya.current;
    jumlahSebelumnya.current = fields.length;
    if (!bertambah || reducedMotion() || !wadahRef.current) return;
    const barisBaru = wadahRef.current.querySelector('[data-item]:last-of-type');
    if (barisBaru) {
      gsap.fromTo(barisBaru, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: 0.18 });
    }
  }, { scope: wadahRef, dependencies: [fields.length] });

  const hapusItem = contextSafe((indeks: number) => {
    const el = wadahRef.current?.querySelectorAll('[data-item]')[indeks];
    if (!el || reducedMotion()) {
      remove(indeks);
      padaUbahItem?.();
      return;
    }
    gsap.to(el, {
      height: 0,
      opacity: 0,
      paddingTop: 0,
      paddingBottom: 0,
      duration: 0.18,
      onComplete: () => {
        remove(indeks);
        padaUbahItem?.();
      },
    });
  });

  const tambahItem = () => {
    append({ kategori_id: '', nama_item: '', qty: 1, satuan: 'pcs', harga_satuan: 0 });
    padaUbahItem?.();
  };

  const items = form.watch('items');
  const aktif = kategori.filter((k) => k.status === 'Aktif');

  return (
    <div className={styles.wadah}>
      <div className={styles.kepala}>
        <h2 className={styles.judul}>Item perawatan</h2>
        <Button varian="secondary" ukuran="small" onClick={tambahItem}>
          <Plus size={16} aria-hidden="true" /> Tambah item
        </Button>
      </div>

      <div className={styles.headerTabel} aria-hidden="true">
        <span className={styles.kolomTabel}>Kategori</span>
        <span className={styles.kolomTabel}>Nama item</span>
        <span className={styles.kolomTabel}>Jumlah</span>
        <span className={styles.kolomTabel}>Satuan</span>
        <span className={styles.kolomTabel}>Harga satuan</span>
        <span className={styles.kolomTabel}>Subtotal</span>
        <span />
      </div>

      <div className={styles.daftar} ref={wadahRef}>
        {fields.map((f, i) => {
          const qty = Number(items[i]?.qty) || 0;
          const harga = Number(items[i]?.harga_satuan) || 0;
          const katSaatIni = items[i]?.kategori_id;
          const opsiKategori = aktif.some((k) => k.kategori_id === katSaatIni)
            ? aktif
            : kategori.filter((k) => k.kategori_id === katSaatIni).concat(aktif);
          return (
            <div className={styles.item} data-item key={f.id}>
              <div className={styles.baris}>
                {bungkusField(`items.${i}.kategori_id`, 'Kategori', form.formState.errors.items?.[i]?.kategori_id?.message,
                  <SelectInput
                    aria-label={`Kategori item ${i + 1}`}
                    {...form.register(`items.${i}.kategori_id`)}
                    onChange={(e) => ubah(`items.${i}.kategori_id`, () => form.register(`items.${i}.kategori_id`).onChange(e))}
                  >
                    <option value="">Pilih kategori</option>
                    {opsiKategori.map((k) => (
                      <option key={k.kategori_id} value={k.kategori_id}>
                        {k.nama}{k.status !== 'Aktif' ? ' (nonaktif)' : ''}
                      </option>
                    ))}
                  </SelectInput>
                )}
                {bungkusField(`items.${i}.nama_item`, 'Nama item', form.formState.errors.items?.[i]?.nama_item?.message,
                  <TextInput
                    aria-label={`Nama item ${i + 1}`}
                    placeholder="Contoh: Oli mesin 0,8 L"
                    {...form.register(`items.${i}.nama_item`)}
                    onChange={(e) => ubah(`items.${i}.nama_item`, () => form.register(`items.${i}.nama_item`).onChange(e))}
                  />
                )}
              </div>
              <div className={styles.barisTiga}>
                {bungkusField(`items.${i}.qty`, 'Jumlah', form.formState.errors.items?.[i]?.qty?.message,
                  <TextInput
                    aria-label={`Jumlah item ${i + 1}`}
                    inputMode="numeric"
                    {...form.register(`items.${i}.qty`, { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
                    onChange={(e) => ubah(`items.${i}.qty`, () => form.register(`items.${i}.qty`).onChange(e))}
                  />
                )}
                {bungkusField(`items.${i}.satuan`, 'Satuan', form.formState.errors.items?.[i]?.satuan?.message,
                  <TextInput
                    aria-label={`Satuan item ${i + 1}`}
                    placeholder="botol / set / pcs"
                    {...form.register(`items.${i}.satuan`)}
                  />
                )}
              </div>
              {bungkusField(`items.${i}.harga_satuan`, 'Harga satuan', form.formState.errors.items?.[i]?.harga_satuan?.message,
                <MoneyInput
                  aria-label={`Harga satuan item ${i + 1}`}
                  nilai={harga}
                  padaUbah={(v) => ubah(`items.${i}.harga_satuan`, () =>
                    form.setValue(`items.${i}.harga_satuan`, v, { shouldDirty: true }))}
                />
              )}
              <div className={styles.subtotal}>
                <span>Subtotal</span>
                <span className={styles.subtotalAngka}>{formatRupiah(qty * harga)}</span>
              </div>
              <button
                type="button"
                className={styles.hapus}
                onClick={() => hapusItem(i)}
                disabled={fields.length === 1}
                aria-label={`Hapus item ${i + 1}`}
              >
                <Trash2 size={15} aria-hidden="true" /> Hapus
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
