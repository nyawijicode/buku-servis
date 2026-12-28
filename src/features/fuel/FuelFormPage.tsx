import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ArrowLeft, Fuel } from 'lucide-react';
import { Button } from '../../components/Button';
import { Field, MoneyInput, Peringatan, SelectInput, TextArea, TextInput } from '../../components/Field';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, requestId, rpc } from '../../lib/api';
import { formatAngka, hariIniIso } from '../../lib/format';
import { fuelLogSchema, type FormBbm } from '../../lib/schemas';
import type {
  FuelConfig, FuelLastOdometer, FuelLogDetail, SaveFuelResult, Vehicle,
} from '../../lib/types';
import { ReceiptAttach } from '../receipts/ReceiptAttach';
import { formatRasioBbm } from './fuelRatio';
import styles from './FuelFormPage.module.css';

const DEFAULT_BBM_HARGA: Record<string, number> = {
  Pertalite: 10000,
  Pertamax: 12100,
  'Pertamax Green 95': 13000,
  'Pertamax Turbo': 13500,
  Solar: 6800,
  Dexlite: 13400,
  'Pertamina Dex': 13800,
};

export function FuelFormPage() {
  const { id: idEdit } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const tokenSimpan = useRef(requestId());
  const [errorSimpan, setErrorSimpan] = useState('');
  const [notaId, setNotaId] = useState('');
  const [namaFile, setNamaFile] = useState('');

  const kendaraan = useQuery({ queryKey: ['vehicles'], queryFn: () => rpc<Vehicle[]>('vehicles.list') });
  const bbmConfig = useQuery({ queryKey: ['fuel', 'config'], queryFn: () => rpc<FuelConfig[]>('fuel.configList') });
  const detail = useQuery({
    queryKey: ['fuel', 'get', idEdit],
    queryFn: () => rpc<FuelLogDetail>('fuel.get', { bbm_log_id: idEdit }),
    enabled: Boolean(idEdit),
  });

  const aktif = useMemo(
    () => (kendaraan.data || []).filter((v) => v.status === 'Aktif'),
    [kendaraan.data]
  );
  const unitParam = params.get('unit') || '';

  const hargaMap = useMemo(() => {
    const map: Record<string, number> = { ...DEFAULT_BBM_HARGA };
    for (const c of bbmConfig.data || []) {
      map[c.jenis_bbm] = c.harga_per_liter;
    }
    return map;
  }, [bbmConfig.data]);

  const defaultValues = useMemo<FormBbm>(() => {
    const l = detail.data?.log;
    const initialUnit = l?.kendaraan_id || unitParam || (aktif.length === 1 ? aktif[0].kendaraan_id : '');
    const unitObj = (kendaraan.data || []).find((v) => v.kendaraan_id === initialUnit);
    const defaultJenisBbm = l?.jenis_bbm || unitObj?.jenis_bbm || 'Pertalite';
    return {
      kendaraan_id: initialUnit,
      tanggal: l?.tanggal || hariIniIso(),
      jenis_bbm: defaultJenisBbm,
      odometer_sebelum: l?.odometer_sebelum ?? 0,
      odometer_baru: l?.odometer_baru ?? 0,
      nominal: l?.nominal ?? 0,
      harga_per_liter: l?.harga_per_liter || hargaMap[defaultJenisBbm] || 10000,
      spbu: l?.spbu || '',
      no_nota: l?.no_nota || '',
      catatan: l?.catatan || '',
      nota_id: l?.nota_id || '',
    };
  }, [detail.data, unitParam, aktif, kendaraan.data, hargaMap]);

  const form = useForm<FormBbm>({
    resolver: zodResolver(fuelLogSchema),
    defaultValues,
  });

  useEffect(() => {
    if (detail.isSuccess) form.reset(defaultValues);
  }, [detail.isSuccess, defaultValues, form]);

  useEffect(() => {
    if (detail.data?.nota) {
      setNotaId(detail.data.nota.nota_id);
      setNamaFile(detail.data.nota.nama_file);
    }
  }, [detail.data]);

  const kendaraanDipilih = form.watch('kendaraan_id');
  const lastOdo = useQuery({
    queryKey: ['fuel', 'lastOdometer', kendaraanDipilih, idEdit || ''],
    queryFn: () => rpc<FuelLastOdometer>('fuel.lastOdometer', {
      kendaraan_id: kendaraanDipilih,
      exclude_bbm_log_id: idEdit || undefined,
    }),
    enabled: Boolean(kendaraanDipilih) && !idEdit,
  });

  useEffect(() => {
    if (idEdit || !lastOdo.isSuccess) return;
    form.setValue('odometer_sebelum', lastOdo.data.odometer_sebelum, { shouldValidate: false });
    if (lastOdo.data.jenis_bbm) {
      form.setValue('jenis_bbm', lastOdo.data.jenis_bbm, { shouldValidate: false });
      form.setValue('harga_per_liter', hargaMap[lastOdo.data.jenis_bbm] || 10000, { shouldValidate: false });
    }
  }, [idEdit, lastOdo.isSuccess, lastOdo.data, form, hargaMap]);

  const simpan = useMutation({
    mutationFn: (nilai: FormBbm) => rpc<SaveFuelResult>('fuel.save', {
      request_id: tokenSimpan.current,
      bbm_log_id: idEdit,
      ...nilai,
      nota_id: notaId || undefined,
    }),
    onSuccess: async (hasil) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fuel'] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      ]);
      tampil(idEdit ? 'Riwayat BBM diperbarui.' : 'Pengisian BBM tersimpan.', 'sukses');
      navigate(`/bbm/${hasil.fuel.log.bbm_log_id}${idEdit ? '' : '?baru=1'}`);
    },
    onError: (err) => {
      setErrorSimpan(
        err instanceof ApiError && err.code !== 'SERVER'
          ? err.message
          : 'Belum tersimpan. Periksa koneksi lalu coba lagi.'
      );
    },
  });

  const odoSebelum = Number(form.watch('odometer_sebelum')) || 0;
  const odoBaru = Number(form.watch('odometer_baru')) || 0;
  const nominal = Number(form.watch('nominal')) || 0;
  const hargaPerLiter = Number(form.watch('harga_per_liter')) || 0;
  const jarak = odoBaru > odoSebelum ? odoBaru - odoSebelum : 0;
  const estimasiLiter = hargaPerLiter > 0 && nominal > 0 ? Math.round((nominal / hargaPerLiter) * 100) / 100 : 0;
  const konsumsiKmPerLiter = jarak > 0 && estimasiLiter > 0 ? Math.round((jarak / estimasiLiter) * 100) / 100 : 0;
  const unitAktifObj = (kendaraan.data || []).find((v) => v.kendaraan_id === kendaraanDipilih);
  const infoRasio = formatRasioBbm(konsumsiKmPerLiter, unitAktifObj?.jenis, form.watch('jenis_bbm'));

  const daftarBbm = useMemo(() => {
    const aktifBbm = (bbmConfig.data || []).filter((b) => b.status === 'Aktif').map((b) => b.jenis_bbm);
    const base = aktifBbm.length ? aktifBbm : Object.keys(DEFAULT_BBM_HARGA);
    const current = form.watch('jenis_bbm');
    if (current && !base.includes(current)) return [current, ...base];
    return base;
  }, [bbmConfig.data, form]);

  const hintOdoSebelum = useMemo(() => {
    if (idEdit) return 'Bisa diubah manual bila diperlukan.';
    if (!kendaraanDipilih) return 'Pilih unit terlebih dahulu.';
    if (lastOdo.isPending) return 'Mengambil odometer terakhir…';
    if (lastOdo.data?.sumber === 'bbm') {
      return 'Otomatis dari pengisian BBM terakhir (bisa diubah manual).';
    }
    if (lastOdo.data?.sumber === 'servis') {
      return 'Diambil dari odometer servis / unit terakhir (bisa diubah manual).';
    }
    return 'Belum ada riwayat odometer, silakan isi manual.';
  }, [idEdit, kendaraanDipilih, lastOdo.isPending, lastOdo.data]);

  const tanggalDepan = Boolean(form.watch('tanggal') && form.watch('tanggal') > hariIniIso());

  return (
    <div className={styles.wadah}>
      <div className={styles.kepala}>
        <Button varian="ghost" ikon onClick={() => navigate(-1)} aria-label="Kembali">
          <ArrowLeft size={20} />
        </Button>
        <h1>{idEdit ? 'Ubah catatan BBM' : 'Catat pengisian BBM'}</h1>
      </div>

      {(kendaraan.isPending || (idEdit && detail.isPending)) && <SkeletonList jumlah={4} />}
      {(kendaraan.isError || detail.isError) && (
        <ErrorState
          pesan="Gagal memuat data form."
          padaUlang={() => { kendaraan.refetch(); detail.refetch(); }}
        />
      )}

      {kendaraan.isSuccess && (!idEdit || detail.isSuccess) && (
        <form className={styles.form} onSubmit={form.handleSubmit((v) => { setErrorSimpan(''); simpan.mutate(v); })}>
          {errorSimpan && <div className={styles.errorBanner} role="alert">{errorSimpan}</div>}

          <div className={styles.panel}>
            <div className={styles.grid}>
              <Field label="Unit kendaraan" htmlFor="bbm-unit" wajib error={form.formState.errors.kendaraan_id?.message}>
                <SelectInput
                  id="bbm-unit"
                  disabled={Boolean(idEdit)}
                  {...form.register('kendaraan_id')}
                >
                  <option value="">Pilih unit kendaraan</option>
                  {(idEdit ? kendaraan.data : aktif).map((v) => (
                    <option key={v.kendaraan_id} value={v.kendaraan_id}>
                      [{v.plat_nomor}] {v.nama_unit}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Tanggal pengisian" htmlFor="bbm-tanggal" wajib error={form.formState.errors.tanggal?.message}>
                <TextInput id="bbm-tanggal" type="date" {...form.register('tanggal')} />
              </Field>
            </div>
            {tanggalDepan && <Peringatan>Tanggal pengisian di masa depan. Periksa kembali sebelum menyimpan.</Peringatan>}

            <div className={styles.grid}>
              <Field
                label="Odometer sebelumnya (km)"
                htmlFor="bbm-odo-sebelum"
                wajib
                hint={hintOdoSebelum}
                error={form.formState.errors.odometer_sebelum?.message}
              >
                <TextInput
                  id="bbm-odo-sebelum"
                  inputMode="numeric"
                  {...form.register('odometer_sebelum', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
                />
              </Field>
              <Field
                label="Odometer baru saat isi BBM (km)"
                htmlFor="bbm-odo-baru"
                wajib
                hint={jarak > 0 ? `Jarak tempuh: ${formatAngka(jarak)} km` : 'Harus lebih besar dari odometer sebelumnya'}
                error={form.formState.errors.odometer_baru?.message}
              >
                <TextInput
                  id="bbm-odo-baru"
                  inputMode="numeric"
                  {...form.register('odometer_baru', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
                />
              </Field>
            </div>

            <div className={styles.gridTiga}>
              <Field label="Jenis BBM" htmlFor="bbm-jenis" wajib error={form.formState.errors.jenis_bbm?.message}>
                <SelectInput
                  id="bbm-jenis"
                  {...form.register('jenis_bbm')}
                  onChange={(e) => {
                    const val = e.target.value;
                    form.setValue('jenis_bbm', val, { shouldDirty: true });
                    if (hargaMap[val]) {
                      form.setValue('harga_per_liter', hargaMap[val], { shouldDirty: true });
                    }
                  }}
                >
                  {daftarBbm.map((nama) => (
                    <option key={nama} value={nama}>{nama}</option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Harga per liter" wajib error={form.formState.errors.harga_per_liter?.message}>
                <MoneyInput
                  aria-label="Harga per liter"
                  nilai={hargaPerLiter}
                  padaUbah={(v) => form.setValue('harga_per_liter', v, { shouldDirty: true })}
                />
              </Field>
              <Field label="Nominal pengisian" wajib error={form.formState.errors.nominal?.message}>
                <MoneyInput
                  aria-label="Nominal pengisian"
                  nilai={nominal}
                  padaUbah={(v) => form.setValue('nominal', v, { shouldDirty: true })}
                />
              </Field>
            </div>

            <div className={styles.hasilCard}>
              <div className={styles.hasilItem}>
                <span className={styles.hasilLabel}>Jumlah BBM otomatis</span>
                <strong className={styles.hasilNilai}>
                  {estimasiLiter > 0 ? `${estimasiLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Liter` : '0 Liter'}
                </strong>
              </div>
              <div className={styles.hasilItem}>
                <span className={styles.hasilLabel}>Jarak tempuh</span>
                <strong className={styles.hasilNilai}>{formatAngka(jarak)} km</strong>
              </div>
              <div className={styles.hasilItem}>
                <span className={styles.hasilLabel}>Perbandingan konsumsi</span>
                <strong className={`${styles.hasilNilai} ${konsumsiKmPerLiter > 0 ? styles.hasilHighlight : ''}`}>
                  <Fuel size={16} aria-hidden="true" />
                  {konsumsiKmPerLiter > 0 ? `${infoRasio.rasioTeks} (${infoRasio.kmPerLiterTeks})` : '—'}
                </strong>
                {konsumsiKmPerLiter > 0 && (
                  <span className="keterangan">
                    {infoRasio.penjelasan}{infoRasio.labelStatus ? ` · ${infoRasio.labelStatus}` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className={styles.panel}>
            <div className={styles.grid}>
              <Field label="SPBU / Lokasi" htmlFor="bbm-spbu" error={form.formState.errors.spbu?.message}>
                <TextInput id="bbm-spbu" placeholder="Contoh: SPBU Pertamina 34-401" {...form.register('spbu')} />
              </Field>
              <Field label="Nomor nota" htmlFor="bbm-no-nota" error={form.formState.errors.no_nota?.message}>
                <TextInput id="bbm-no-nota" placeholder="Opsional" {...form.register('no_nota')} />
              </Field>
            </div>
            <Field label="Catatan" htmlFor="bbm-catatan" error={form.formState.errors.catatan?.message}>
              <TextArea id="bbm-catatan" placeholder="Opsional (mis. perjalanan luar kota)" {...form.register('catatan')} />
            </Field>
            <ReceiptAttach
              notaId={notaId}
              namaFile={namaFile}
              padaUbah={(id, nama) => { setNotaId(id); setNamaFile(nama); }}
              nonaktif={simpan.isPending}
            />
          </div>

          <div className={styles.aksi}>
            <Button varian="secondary" onClick={() => navigate(-1)} disabled={simpan.isPending}>
              Batal
            </Button>
            <Button type="submit" disabled={simpan.isPending}>
              {simpan.isPending ? 'Menyimpan…' : idEdit ? 'Simpan perubahan' : 'Simpan pengisian BBM'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
