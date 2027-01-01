import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/Dialog';
import { Field, SelectInput, TextInput } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { formatWaktu } from '../../lib/format';
import { userSchema, type FormUser } from '../../lib/schemas';
import type { AuthMe, UserSummary } from '../../lib/types';
import styles from './UsersPage.module.css';

const DEFAULT_FORM: FormUser = {
  username: '',
  nama: '',
  role: 'operator',
  status: 'Aktif',
  password: '',
};

export function UsersPage() {
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const [sheetBuka, setSheetBuka] = useState(false);
  const [editUser, setEditUser] = useState<UserSummary | null>(null);
  const [konfirmasiStatus, setKonfirmasiStatus] = useState<UserSummary | null>(null);
  const [konfirmasiHapus, setKonfirmasiHapus] = useState<UserSummary | null>(null);

  const isAdmin = me.data?.user.role === 'admin';
  const daftar = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => rpc<UserSummary[]>('users.list'),
    enabled: isAdmin,
  });

  const form = useForm<FormUser>({
    resolver: zodResolver(userSchema),
    defaultValues: DEFAULT_FORM,
  });

  const simpan = useMutation({
    mutationFn: (nilai: FormUser) => rpc<UserSummary>('users.save', {
      ...nilai,
      user_id: editUser?.user_id,
    }),
    onSuccess: async () => {
      setSheetBuka(false);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      tampil(editUser ? 'Data user diperbarui.' : 'User baru ditambahkan.', 'sukses');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'DUPLICATE') {
        form.setError('username', { message: err.message });
      } else {
        tampil(err instanceof ApiError ? err.message : 'Belum tersimpan.', 'error');
      }
    },
  });

  const ubahStatus = useMutation({
    mutationFn: (u: UserSummary) => rpc<UserSummary>('users.save', {
      user_id: u.user_id,
      username: u.username,
      nama: u.nama,
      role: u.role,
      status: u.status === 'Aktif' ? 'Tidak Aktif' : 'Aktif',
      password: '',
    }),
    onSuccess: async () => {
      setKonfirmasiStatus(null);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      tampil('Status user diperbarui.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Perubahan gagal.', 'error'),
  });

  const hapus = useMutation({
    mutationFn: (u: UserSummary) => rpc('users.delete', { user_id: u.user_id }),
    onSuccess: async () => {
      setKonfirmasiHapus(null);
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      tampil('User dihapus.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Gagal menghapus user.', 'error'),
  });

  if (me.isSuccess && !isAdmin) return <Navigate to="/servis" replace />;

  const bukaTambah = () => {
    setEditUser(null);
    form.reset(DEFAULT_FORM);
    setSheetBuka(true);
  };

  const bukaUbah = (u: UserSummary) => {
    setEditUser(u);
    form.reset({
      username: u.username,
      nama: u.nama,
      role: u.role,
      status: u.status,
      password: '',
    });
    setSheetBuka(true);
  };

  const padaKirim = form.handleSubmit((nilai) => {
    if (!editUser && nilai.password.length < 6) {
      form.setError('password', { message: 'Password awal minimal 6 karakter' });
      return;
    }
    if (editUser && nilai.password.length > 0 && nilai.password.length < 6) {
      form.setError('password', { message: 'Password baru minimal 6 karakter' });
      return;
    }
    simpan.mutate(nilai);
  });

  return (
    <section>
      <div className={styles.kepala}>
        <div>
          <h1>Kelola user</h1>
          <p className="keterangan">Tambah, ubah role/password, nonaktifkan, atau hapus akun pengguna.</p>
        </div>
        <Button onClick={bukaTambah}><Plus size={18} aria-hidden="true" /> Tambah user</Button>
      </div>

      {daftar.isPending && <SkeletonList jumlah={4} />}
      {daftar.isError && (
        <ErrorState
          pesan={daftar.error instanceof ApiError ? daftar.error.message : 'Gagal memuat daftar user.'}
          padaUlang={() => daftar.refetch()}
        />
      )}
      {daftar.isSuccess && (
        <div className={styles.daftar}>
          {daftar.data.map((u) => {
            const akunSendiri = u.user_id === me.data?.user.user_id;
            return (
              <div className={styles.baris} key={u.user_id}>
                <div className={styles.kiri}>
                  <div className={styles.atas}>
                    <span className={styles.nama}>{u.nama}</span>
                    <span className={styles.username}>@{u.username}</span>
                    <span className={`${styles.roleBadge} ${styles[`role_${u.role}`]}`}>{u.role}</span>
                    <span className={u.status === 'Aktif' ? styles.status : `${styles.status} ${styles.nonaktif}`}>
                      {u.status}
                    </span>
                    {akunSendiri && <span className={styles.sendiri}>Akun Anda</span>}
                  </div>
                  <span className={styles.meta}>
                    {u.user_id}
                    {u.terakhir_login ? ` · Login terakhir ${formatWaktu(u.terakhir_login)}` : ' · Belum pernah login'}
                    {u.butuh_aktivasi ? ' · Menunggu aktivasi password awal' : ''}
                  </span>
                </div>
                <div className={styles.kanan}>
                  <Button varian="secondary" ukuran="small" onClick={() => bukaUbah(u)}>Ubah</Button>
                  <Button
                    varian="secondary"
                    ukuran="small"
                    disabled={akunSendiri}
                    onClick={() => setKonfirmasiStatus(u)}
                  >
                    {u.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                  <Button
                    varian="danger"
                    ukuran="small"
                    disabled={akunSendiri}
                    aria-label={`Hapus ${u.username}`}
                    onClick={() => setKonfirmasiHapus(u)}
                  >
                    <Trash2 size={14} aria-hidden="true" /> Hapus
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Sheet buka={sheetBuka} judul={editUser ? 'Ubah user' : 'Tambah user'} saatTutup={() => setSheetBuka(false)}>
        <form className={styles.form} onSubmit={padaKirim}>
          <Field label="Username" htmlFor="u-username" wajib error={form.formState.errors.username?.message}>
            <TextInput id="u-username" placeholder="Contoh: budi_owner" autoCapitalize="none" {...form.register('username')} />
          </Field>
          <Field label="Nama lengkap" htmlFor="u-nama" wajib error={form.formState.errors.nama?.message}>
            <TextInput id="u-nama" placeholder="Contoh: Budi Santoso" {...form.register('nama')} />
          </Field>
          <div className={styles.barisForm}>
            <Field label="Role" htmlFor="u-role" wajib error={form.formState.errors.role?.message}>
              <SelectInput id="u-role" disabled={editUser?.user_id === me.data?.user.user_id} {...form.register('role')}>
                <option value="operator">operator (auto hapus 30 hari)</option>
                <option value="owner">owner (permanen)</option>
                <option value="admin">admin (semua akses)</option>
              </SelectInput>
            </Field>
            <Field label="Status" htmlFor="u-status" wajib error={form.formState.errors.status?.message}>
              <SelectInput id="u-status" disabled={editUser?.user_id === me.data?.user.user_id} {...form.register('status')}>
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
              </SelectInput>
            </Field>
          </div>
          <Field
            label={editUser ? 'Reset password (opsional)' : 'Password awal'}
            htmlFor="u-password"
            wajib={!editUser}
            hint={editUser ? 'Kosongkan jika tidak ingin mengganti password.' : 'Minimal 6 karakter.'}
            error={form.formState.errors.password?.message}
          >
            <TextInput
              id="u-password"
              type="text"
              autoComplete="off"
              placeholder={editUser ? 'Isi untuk reset password' : 'Minimal 6 karakter'}
              {...form.register('password')}
            />
          </Field>
          <div className={styles.aksi}>
            <Button varian="secondary" onClick={() => setSheetBuka(false)} disabled={simpan.isPending}>Batal</Button>
            <Button type="submit" disabled={simpan.isPending}>
              {simpan.isPending ? 'Menyimpan…' : 'Simpan user'}
            </Button>
          </div>
        </form>
      </Sheet>

      <ConfirmDialog
        buka={Boolean(konfirmasiStatus)}
        judul={konfirmasiStatus?.status === 'Aktif' ? 'Nonaktifkan user' : 'Aktifkan user'}
        pesan={konfirmasiStatus?.status === 'Aktif'
          ? `Nonaktifkan akun "${konfirmasiStatus?.username}"? Sesi aktifnya akan langsung keluar.`
          : `Aktifkan kembali akun "${konfirmasiStatus?.username}"?`}
        labelKonfirmasi={konfirmasiStatus?.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
        varian={konfirmasiStatus?.status === 'Aktif' ? 'danger' : 'primary'}
        memuat={ubahStatus.isPending}
        saatKonfirmasi={() => konfirmasiStatus && ubahStatus.mutate(konfirmasiStatus)}
        saatTutup={() => setKonfirmasiStatus(null)}
      />

      <ConfirmDialog
        buka={Boolean(konfirmasiHapus)}
        judul="Hapus user"
        pesan={`Hapus akun "${konfirmasiHapus?.username}" secara permanen? Tindakan ini tidak bisa dibatalkan.`}
        labelKonfirmasi="Hapus user"
        varian="danger"
        memuat={hapus.isPending}
        saatKonfirmasi={() => konfirmasiHapus && hapus.mutate(konfirmasiHapus)}
        saatTutup={() => setKonfirmasiHapus(null)}
      />
    </section>
  );
}
