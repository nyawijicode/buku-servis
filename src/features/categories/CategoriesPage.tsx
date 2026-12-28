import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/Dialog';
import { Field, SelectInput, TextInput } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { categorySchema, type FormKategori } from '../../lib/schemas';
import type { AuthMe, Category } from '../../lib/types';
import styles from './CategoriesPage.module.css';

const DEFAULT_FORM: FormKategori = {
  nama: '',
  berlaku_untuk: 'Keduanya',
  status: 'Aktif',
};

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const [sheetBuka, setSheetBuka] = useState(false);
  const [edit, setEdit] = useState<Category | null>(null);
  const [konfirmasi, setKonfirmasi] = useState<Category | null>(null);

  const daftar = useQuery({
    queryKey: ['categories'],
    queryFn: () => rpc<Category[]>('categories.list'),
    enabled: me.data?.user.role === 'admin',
  });

  const form = useForm<FormKategori>({
    resolver: zodResolver(categorySchema),
    defaultValues: DEFAULT_FORM,
  });

  const simpan = useMutation({
    mutationFn: (nilai: FormKategori) => rpc<Category>('categories.save', {
      ...nilai,
      kategori_id: edit?.kategori_id,
    }),
    onSuccess: async () => {
      setSheetBuka(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ]);
      tampil(edit ? 'Kategori diperbarui.' : 'Kategori ditambahkan.', 'sukses');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'DUPLICATE') {
        form.setError('nama', { message: err.message });
      } else {
        tampil(err instanceof ApiError ? err.message : 'Belum tersimpan.', 'error');
      }
    },
  });

  const ubahStatus = useMutation({
    mutationFn: (k: Category) => rpc<Category>('categories.save', {
      kategori_id: k.kategori_id,
      nama: k.nama,
      berlaku_untuk: k.berlaku_untuk,
      status: k.status === 'Aktif' ? 'Tidak Aktif' : 'Aktif',
    }),
    onSuccess: async () => {
      setKonfirmasi(null);
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      tampil('Status kategori diperbarui.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Perubahan gagal.', 'error'),
  });

  if (me.isSuccess && me.data.user.role !== 'admin') return <Navigate to="/" replace />;

  const bukaTambah = () => {
    setEdit(null);
    form.reset(DEFAULT_FORM);
    setSheetBuka(true);
  };
  const bukaUbah = (k: Category) => {
    setEdit(k);
    form.reset({ nama: k.nama, berlaku_untuk: k.berlaku_untuk, status: k.status });
    setSheetBuka(true);
  };

  return (
    <section>
      <div className={styles.kepala}>
        <h1>Kategori</h1>
        <Button onClick={bukaTambah}><Plus size={18} aria-hidden="true" /> Tambah kategori</Button>
      </div>

      {daftar.isPending && <SkeletonList jumlah={6} />}
      {daftar.isError && (
        <ErrorState
          pesan={daftar.error instanceof ApiError ? daftar.error.message : 'Gagal memuat kategori.'}
          padaUlang={() => daftar.refetch()}
        />
      )}
      {daftar.isSuccess && (
        <div className={styles.daftar}>
          {daftar.data.map((k) => (
            <div className={styles.baris} key={k.kategori_id}>
              <div className={styles.kiri}>
                <span className={styles.nama}>{k.nama}</span>
                <span className={styles.meta}>{k.berlaku_untuk}</span>
                <span className={k.status === 'Aktif' ? styles.status : `${styles.status} ${styles.nonaktif}`}>
                  {k.status}
                </span>
              </div>
              <div className={styles.kanan}>
                <Button varian="secondary" ukuran="small" onClick={() => bukaUbah(k)}>Ubah</Button>
                <Button varian="secondary" ukuran="small" onClick={() => setKonfirmasi(k)}>
                  {k.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet buka={sheetBuka} judul={edit ? 'Ubah kategori' : 'Tambah kategori'} saatTutup={() => setSheetBuka(false)}>
        <form className={styles.form} onSubmit={form.handleSubmit((v) => simpan.mutate(v))}>
          <Field label="Nama kategori" htmlFor="nama" wajib error={form.formState.errors.nama?.message}>
            <TextInput id="nama" placeholder="Contoh: Ganti oli mesin" {...form.register('nama')} />
          </Field>
          <Field label="Berlaku untuk" htmlFor="berlaku_untuk" wajib>
            <SelectInput id="berlaku_untuk" {...form.register('berlaku_untuk')}>
              <option value="Keduanya">Keduanya</option>
              <option value="Motor">Motor</option>
              <option value="Mobil">Mobil</option>
            </SelectInput>
          </Field>
          <Field label="Status" htmlFor="status" wajib>
            <SelectInput id="status" {...form.register('status')}>
              <option value="Aktif">Aktif</option>
              <option value="Tidak Aktif">Tidak Aktif</option>
            </SelectInput>
          </Field>
          <div className={styles.aksi}>
            <Button varian="secondary" onClick={() => setSheetBuka(false)} disabled={simpan.isPending}>Batal</Button>
            <Button type="submit" disabled={simpan.isPending}>
              {simpan.isPending ? 'Menyimpan…' : 'Simpan kategori'}
            </Button>
          </div>
        </form>
      </Sheet>

      <ConfirmDialog
        buka={Boolean(konfirmasi)}
        judul={konfirmasi?.status === 'Aktif' ? 'Nonaktifkan kategori' : 'Aktifkan kategori'}
        pesan={konfirmasi?.status === 'Aktif'
          ? `Nonaktifkan kategori "${konfirmasi?.nama}"? Kategori ini tidak muncul di pilihan item baru.`
          : `Aktifkan kategori "${konfirmasi?.nama}"?`}
        labelKonfirmasi={konfirmasi?.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
        varian={konfirmasi?.status === 'Aktif' ? 'danger' : 'primary'}
        memuat={ubahStatus.isPending}
        saatKonfirmasi={() => konfirmasi && ubahStatus.mutate(konfirmasi)}
        saatTutup={() => setKonfirmasi(null)}
      />
    </section>
  );
}
