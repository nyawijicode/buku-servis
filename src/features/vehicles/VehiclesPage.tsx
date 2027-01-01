import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { ConfirmDialog } from '../../components/Dialog';
import { Field, SelectInput, TextArea, TextInput } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { formatAngka, formatOdometer } from '../../lib/format';
import { vehicleSchema, type FormUnit } from '../../lib/schemas';
import type { AuthMe, FuelConfig, UserSummary, Vehicle } from '../../lib/types';
import styles from './VehiclesPage.module.css';

const DEFAULT_BBM_OPSI = [
  'Pertalite',
  'Pertamax',
  'Pertamax Green 95',
  'Pertamax Turbo',
  'Solar',
  'Dexlite',
  'Pertamina Dex',
];

const DEFAULT_FORM: FormUnit = {
  jenis: 'Motor',
  nama_unit: '',
  merek: '',
  model: '',
  tahun: String(new Date().getFullYear()),
  plat_nomor: '',
  jenis_bbm: 'Pertalite',
  odometer_terakhir: 0,
  catatan: '',
};

export function VehiclesPage() {
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const [sheetBuka, setSheetBuka] = useState(false);
  const [editUnit, setEditUnit] = useState<Vehicle | null>(null);
  const [konfirmasi, setKonfirmasi] = useState<Vehicle | null>(null);
  const [filterUser, setFilterUser] = useState('');

  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const isAdmin = me.data?.user.role === 'admin';
  const daftarUsers = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => rpc<UserSummary[]>('users.list'),
    enabled: isAdmin,
  });

  const daftar = useQuery({
    queryKey: ['vehicles', filterUser],
    queryFn: () => rpc<Vehicle[]>('vehicles.list', filterUser ? { created_by: filterUser } : {}),
  });
  const bbmConfig = useQuery({
    queryKey: ['fuel', 'config'],
    queryFn: () => rpc<FuelConfig[]>('fuel.configList'),
  });
  const opsiBbm = (bbmConfig.data || []).filter((b) => b.status === 'Aktif').map((b) => b.jenis_bbm);
  const daftarBbm = opsiBbm.length ? opsiBbm : DEFAULT_BBM_OPSI;

  const form = useForm<FormUnit>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: DEFAULT_FORM,
  });

  const bukaTambah = () => {
    setEditUnit(null);
    form.reset(DEFAULT_FORM);
    setSheetBuka(true);
  };

  const bukaUbah = (u: Vehicle) => {
    setEditUnit(u);
    form.reset({
      jenis: u.jenis,
      nama_unit: u.nama_unit,
      merek: u.merek,
      model: u.model,
      tahun: u.tahun,
      plat_nomor: u.plat_nomor,
      jenis_bbm: u.jenis_bbm || (u.jenis === 'Mobil' ? 'Pertamax' : 'Pertalite'),
      odometer_terakhir: u.odometer_terakhir,
      catatan: u.catatan,
    });
    setSheetBuka(true);
  };

  const simpan = useMutation({
    mutationFn: (nilai: FormUnit) => rpc<Vehicle>('vehicles.save', {
      ...nilai,
      kendaraan_id: editUnit?.kendaraan_id,
    }),
    onSuccess: async () => {
      setSheetBuka(false);
      await queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      tampil(editUnit ? 'Unit diperbarui.' : 'Unit ditambahkan.', 'sukses');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'DUPLICATE') {
        form.setError('plat_nomor', { message: err.message });
      } else {
        tampil(err instanceof ApiError ? err.message : 'Belum tersimpan. Periksa koneksi lalu coba lagi.', 'error');
      }
    },
  });

  const ubahStatus = useMutation({
    mutationFn: (u: Vehicle) => rpc<Vehicle>('vehicles.setStatus', {
      kendaraan_id: u.kendaraan_id,
      status: u.status === 'Aktif' ? 'Tidak Aktif' : 'Aktif',
    }),
    onSuccess: async (hasil) => {
      setKonfirmasi(null);
      await queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      tampil(hasil.status === 'Aktif' ? 'Unit diaktifkan.' : 'Unit dinonaktifkan.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Perubahan gagal.', 'error'),
  });

  return (
    <section>
      <div className={styles.kepala}>
        <h1>Unit kendaraan</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {isAdmin && daftarUsers.data && (
            <SelectInput
              aria-label="Filter user pemilik unit"
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              style={{ width: 'auto', minWidth: 160 }}
            >
              <option value="">Semua user</option>
              {daftarUsers.data.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.nama || u.username} ({u.role})
                </option>
              ))}
            </SelectInput>
          )}
          <Button onClick={bukaTambah}><Plus size={18} aria-hidden="true" /> Tambah unit</Button>
        </div>
      </div>

      {daftar.isPending && <SkeletonList jumlah={4} />}
      {daftar.isError && (
        <ErrorState
          pesan={daftar.error instanceof ApiError ? daftar.error.message : 'Gagal memuat unit.'}
          padaUlang={() => daftar.refetch()}
        />
      )}
      {daftar.isSuccess && daftar.data.length === 0 && (
        <EmptyState
          judul="Belum ada unit"
          keterangan="Tambahkan motor atau mobil pertama."
          aksi={<Button onClick={bukaTambah}>Tambah unit</Button>}
        />
      )}
      {daftar.isSuccess && daftar.data.length > 0 && (
        <div className={styles.daftar}>
          {daftar.data.map((u) => (
            <div className={styles.baris} key={u.kendaraan_id}>
              <div className={styles.barisKiri}>
                <div className={styles.barisAtas}>
                  <ChipPlat plat={u.plat_nomor} />
                  <span className={styles.nama}>{u.nama_unit}</span>
                  <span className={u.status === 'Aktif' ? styles.status : `${styles.status} ${styles.statusNonaktif}`}>
                    {u.status}
                  </span>
                </div>
                <span className={styles.meta}>
                  {[u.jenis, u.merek, u.model, u.tahun, u.jenis_bbm || (u.jenis === 'Mobil' ? 'Pertamax' : 'Pertalite')].filter(Boolean).join(' · ')} · Odometer {formatOdometer(u.odometer_terakhir)}
                </span>
              </div>
              <div className={styles.barisKanan}>
                <Button varian="secondary" ukuran="small" onClick={() => bukaUbah(u)}>Ubah</Button>
                <Button
                  varian="secondary"
                  ukuran="small"
                  onClick={() => setKonfirmasi(u)}
                >
                  {u.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet
        buka={sheetBuka}
        judul={editUnit ? 'Ubah unit' : 'Tambah unit'}
        saatTutup={() => setSheetBuka(false)}
      >
        <form className={styles.form} onSubmit={form.handleSubmit((v) => simpan.mutate(v))}>
          <div className={styles.barisForm}>
            <Field label="Jenis" htmlFor="jenis" wajib error={form.formState.errors.jenis?.message}>
              <SelectInput id="jenis" {...form.register('jenis')}>
                <option value="Motor">Motor</option>
                <option value="Mobil">Mobil</option>
              </SelectInput>
            </Field>
            <Field label="Tahun" htmlFor="tahun" wajib error={form.formState.errors.tahun?.message}>
              <TextInput id="tahun" inputMode="numeric" maxLength={4} {...form.register('tahun')} />
            </Field>
          </div>
          <Field label="Nama unit" htmlFor="nama_unit" wajib error={form.formState.errors.nama_unit?.message}>
            <TextInput id="nama_unit" placeholder="Contoh: Beat harian" {...form.register('nama_unit')} />
          </Field>
          <div className={styles.barisForm}>
            <Field label="Merek" htmlFor="merek" error={form.formState.errors.merek?.message}>
              <TextInput id="merek" placeholder="Honda" {...form.register('merek')} />
            </Field>
            <Field label="Model" htmlFor="model" error={form.formState.errors.model?.message}>
              <TextInput id="model" placeholder="BeAT" {...form.register('model')} />
            </Field>
          </div>
          <div className={styles.barisForm}>
            <Field label="Plat nomor" htmlFor="plat_nomor" wajib error={form.formState.errors.plat_nomor?.message}>
              <TextInput id="plat_nomor" placeholder="AB 1234 XYZ" {...form.register('plat_nomor')} />
            </Field>
            <Field label="Jenis BBM" htmlFor="jenis_bbm" wajib error={form.formState.errors.jenis_bbm?.message}>
              <SelectInput id="jenis_bbm" {...form.register('jenis_bbm')}>
                {daftarBbm.map((nama) => (
                  <option key={nama} value={nama}>{nama}</option>
                ))}
              </SelectInput>
            </Field>
          </div>
          <Field
            label="Odometer terakhir (km)"
            htmlFor="odometer_terakhir"
            hint={editUnit ? `Catatan saat ini: ${formatAngka(editUnit.odometer_terakhir)} km` : undefined}
            error={form.formState.errors.odometer_terakhir?.message}
          >
            <TextInput
              id="odometer_terakhir"
              inputMode="numeric"
              {...form.register('odometer_terakhir', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
            />
          </Field>
          <Field label="Catatan" htmlFor="catatan" error={form.formState.errors.catatan?.message}>
            <TextArea id="catatan" {...form.register('catatan')} />
          </Field>
          <div className={styles.aksi}>
            <Button varian="secondary" onClick={() => setSheetBuka(false)} disabled={simpan.isPending}>
              Batal
            </Button>
            <Button type="submit" disabled={simpan.isPending}>
              {simpan.isPending ? 'Menyimpan…' : 'Simpan unit'}
            </Button>
          </div>
        </form>
      </Sheet>

      <ConfirmDialog
        buka={Boolean(konfirmasi)}
        judul={konfirmasi?.status === 'Aktif' ? 'Nonaktifkan unit' : 'Aktifkan unit'}
        pesan={konfirmasi?.status === 'Aktif'
          ? 'Nonaktifkan unit ini? Riwayatnya tetap tersimpan.'
          : `Aktifkan ${konfirmasi?.nama_unit} untuk transaksi baru?`}
        labelKonfirmasi={konfirmasi?.status === 'Aktif' ? 'Nonaktifkan unit' : 'Aktifkan unit'}
        varian={konfirmasi?.status === 'Aktif' ? 'danger' : 'primary'}
        memuat={ubahStatus.isPending}
        saatKonfirmasi={() => konfirmasi && ubahStatus.mutate(konfirmasi)}
        saatTutup={() => setKonfirmasi(null)}
      />
    </section>
  );
}
