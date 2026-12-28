import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { AlertTriangle, ArrowLeft, Fuel } from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/Dialog';
import { Field, MoneyInput, Peringatan, SelectInput, TextArea, TextInput } from '../../components/Field';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, requestId, rpc } from '../../lib/api';
import { formatAngka, formatRupiah, hariIniIso } from '../../lib/format';
import { fuelLogSchema, type FormBbm } from '../../lib/schemas';
import type {
  FuelConfig, FuelLastOdometer, ParsedReceipt, ReceiptImageResult, SaveFuelResult, Vehicle,
} from '../../lib/types';
import { OcrField } from '../receipts/OcrField';
import { PhotoViewer } from '../receipts/PhotoViewer';
import { formatRasioBbm } from './fuelRatio';
import reviewStyles from '../receipts/OcrReviewPage.module.css';
import formStyles from './FuelFormPage.module.css';

const DEFAULT_BBM_HARGA: Record<string, number> = {
  Pertalite: 10000,
  Pertamax: 12100,
  'Pertamax Green 95': 13000,
  'Pertamax Turbo': 13500,
  Solar: 6800,
  Dexlite: 13400,
  'Pertamina Dex': 13800,
};

function isoTanggal(s: string): string {
  const t = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    const tahun = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${tahun}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
}

function angkaDariTeks(s: string): number {
  const bersih = String(s || '').replace(/[^\d]/g, '');
  return bersih ? Number(bersih) : 0;
}

export function FuelOcrReviewPage() {
  const { notaId = '' } = useParams();
  const [params] = useSearchParams();
  const unitParam = params.get('unit') || '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const tokenSimpan = useRef(requestId());
  const blokirKeluar = useRef(true);
  const [dialogKeluar, setDialogKeluar] = useState(false);
  const [errorSimpan, setErrorSimpan] = useState('');
  const [sudahDisimpan, setSudahDisimpan] = useState(false);
  const [diperiksa, setDiperiksa] = useState<Record<string, boolean>>({});
  const daftarKunci = useRef<string[]>([]);

  const gambar = useQuery({
    queryKey: ['nota-gambar', notaId],
    queryFn: () => rpc<ReceiptImageResult>('receipts.getImage', { nota_id: notaId }),
    enabled: Boolean(notaId),
    retry: false,
  });
  const kendaraan = useQuery({ queryKey: ['vehicles'], queryFn: () => rpc<Vehicle[]>('vehicles.list') });
  const bbmConfig = useQuery({ queryKey: ['fuel', 'config'], queryFn: () => rpc<FuelConfig[]>('fuel.configList') });

  const hargaMap = useMemo(() => {
    const map: Record<string, number> = { ...DEFAULT_BBM_HARGA };
    for (const c of bbmConfig.data || []) map[c.jenis_bbm] = c.harga_per_liter;
    return map;
  }, [bbmConfig.data]);

  const parsed: ParsedReceipt | undefined = gambar.data?.parsed;
  const form = useForm<FormBbm>({
    resolver: zodResolver(fuelLogSchema),
    defaultValues: {
      kendaraan_id: unitParam,
      tanggal: hariIniIso(),
      jenis_bbm: 'Pertalite',
      odometer_sebelum: 0,
      odometer_baru: 0,
      nominal: 0,
      harga_per_liter: 10000,
      spbu: '',
      no_nota: '',
      catatan: '',
      nota_id: notaId,
    },
  });

  useEffect(() => {
    if (!gambar.isSuccess || !parsed) return;
    const tgl = isoTanggal(parsed.fields.tanggal) || hariIniIso();
    const nom = parsed.fields.total_nota ?? parsed.subtotal_item ?? 0;
    const odo = angkaDariTeks(parsed.fields.odometer);
    const spbu = parsed.fields.bengkel || '';
    const noNota = parsed.fields.no_nota || '';
    const hargaLiter = parsed.fields.harga_per_liter || 0;

    if (isoTanggal(parsed.fields.tanggal)) form.setValue('tanggal', tgl);
    if (nom > 0) form.setValue('nominal', nom);
    if (odo > 0) form.setValue('odometer_baru', odo);
    if (spbu) form.setValue('spbu', spbu);
    if (noNota) form.setValue('no_nota', noNota);
    if (hargaLiter >= 100) form.setValue('harga_per_liter', hargaLiter);

    const kunci: string[] = [];
    if (isoTanggal(parsed.fields.tanggal)) kunci.push('tanggal');
    if (nom > 0) kunci.push('nominal');
    if (odo > 0) kunci.push('odometer_baru');
    if (spbu) kunci.push('spbu');
    if (noNota) kunci.push('no_nota');
    daftarKunci.current = kunci;
    setDiperiksa({});
  }, [gambar.isSuccess, parsed, form]);

  const kendaraanDipilih = form.watch('kendaraan_id');
  const lastOdo = useQuery({
    queryKey: ['fuel', 'lastOdometer', kendaraanDipilih],
    queryFn: () => rpc<FuelLastOdometer>('fuel.lastOdometer', { kendaraan_id: kendaraanDipilih }),
    enabled: Boolean(kendaraanDipilih),
  });

  useEffect(() => {
    if (!lastOdo.isSuccess) return;
    form.setValue('odometer_sebelum', lastOdo.data.odometer_sebelum, { shouldValidate: false });
    if (lastOdo.data.jenis_bbm) {
      form.setValue('jenis_bbm', lastOdo.data.jenis_bbm, { shouldValidate: false });
      if (!parsed?.fields.harga_per_liter) {
        form.setValue('harga_per_liter', hargaMap[lastOdo.data.jenis_bbm] || 10000, { shouldValidate: false });
      }
    }
  }, [lastOdo.isSuccess, lastOdo.data, form, hargaMap, parsed]);

  const tandaiPeriksa = useCallback((kunci: string) => {
    setDiperiksa((s) => ({ ...s, [kunci]: true }));
  }, []);

  const belum = daftarKunci.current.filter((k) => !diperiksa[k]);
  const setujuiSemua = () => {
    const semua: Record<string, boolean> = {};
    for (const k of daftarKunci.current) semua[k] = true;
    setDiperiksa((s) => ({ ...s, ...semua }));
  };

  useEffect(() => {
    const padaPop = () => {
      if (!blokirKeluar.current || sudahDisimpan) return;
      window.history.pushState(null, '', window.location.pathname + window.location.search);
      setDialogKeluar(true);
    };
    const padaTutup = (e: BeforeUnloadEvent) => {
      if (!blokirKeluar.current || sudahDisimpan) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('popstate', padaPop);
    window.addEventListener('beforeunload', padaTutup);
    return () => {
      window.removeEventListener('popstate', padaPop);
      window.removeEventListener('beforeunload', padaTutup);
    };
  }, [sudahDisimpan]);

  const buangDraftLaluKeluar = async () => {
    blokirKeluar.current = false;
    setDialogKeluar(false);
    await rpc('receipts.discard', { nota_id: notaId }).catch(() => {});
    navigate('/bbm/catat', { replace: true });
  };

  const simpan = useMutation({
    mutationFn: (nilai: FormBbm) => rpc<SaveFuelResult>('fuel.save', {
      request_id: tokenSimpan.current,
      ...nilai,
      nota_id: notaId,
    }),
    onSuccess: async (hasil) => {
      blokirKeluar.current = false;
      setSudahDisimpan(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fuel'] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      ]);
      tampil('Pengisian BBM tersimpan.', 'sukses');
      navigate(`/bbm/${hasil.fuel.log.bbm_log_id}?baru=1`, { replace: true });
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
  const ocrGagal = gambar.data && gambar.data.nota.ocr_status !== 'Berhasil';
  const aktif = (kendaraan.data || []).filter((v) => v.status === 'Aktif');
  const daftarBbm = useMemo(() => {
    const aktifBbm = (bbmConfig.data || []).filter((b) => b.status === 'Aktif').map((b) => b.jenis_bbm);
    return aktifBbm.length ? aktifBbm : Object.keys(DEFAULT_BBM_HARGA);
  }, [bbmConfig.data]);

  const ocrField = (kunci: string, label: string, error?: string, children?: React.ReactNode) => (
    <OcrField
      kunci={kunci}
      label={label}
      belum={!diperiksa[kunci]}
      padaPeriksa={tandaiPeriksa}
      error={error}
    >
      {children}
    </OcrField>
  );

  return (
    <div className={reviewStyles.wadah}>
      <div className={reviewStyles.kepala}>
        <Button varian="ghost" ikon onClick={() => setDialogKeluar(true)} aria-label="Keluar dari periksa nota BBM">
          <ArrowLeft size={20} />
        </Button>
        <h1 className={reviewStyles.judul}>Periksa nota BBM</h1>
      </div>

      {gambar.isPending && <SkeletonList jumlah={5} />}
      {gambar.isError && (
        <ErrorState
          pesan={gambar.error instanceof ApiError ? gambar.error.message : 'Foto nota tidak dapat dimuat.'}
          padaUlang={() => gambar.refetch()}
        />
      )}

      {gambar.isSuccess && (
        <div className={reviewStyles.kolom}>
          <section className={reviewStyles.kolomNota} aria-label="Foto nota BBM">
            <div className={reviewStyles.kepalaNota}>
              <div className={reviewStyles.judulNota}>
                <h2 className={reviewStyles.judulBagian}>Foto nota</h2>
                <span className={reviewStyles.namaNota}>{gambar.data.nama_file}</span>
              </div>
              <span className={`${reviewStyles.statusOcr} ${ocrGagal ? reviewStyles.statusGagal : ''}`}>
                {ocrGagal ? 'Manual' : 'Berhasil'}
              </span>
            </div>
            <div className={reviewStyles.foto}>
              <PhotoViewer
                src={`data:${gambar.data.mime_type};base64,${gambar.data.base64}`}
                alt={`Foto nota ${gambar.data.nama_file}`}
              />
            </div>
            <p className={reviewStyles.petunjukNota}>Geser atau perbesar foto untuk mencocokkan angka dengan kolom pengisian BBM.</p>
          </section>

          <form
            className={reviewStyles.form}
            onSubmit={form.handleSubmit((v) => { setErrorSimpan(''); simpan.mutate(v); })}
          >
            <div className={reviewStyles.kepalaForm}>
              <h2 className={reviewStyles.judulBagian}>Hasil baca nota BBM</h2>
              <p className={reviewStyles.subBagian}>
                {ocrGagal ? 'Isi data secara manual sesuai struk.' : 'Periksa hasil baca, isi odometer baru, lalu simpan.'}
              </p>
            </div>

            {ocrGagal && (
              <div className={reviewStyles.peringatan} role="status">
                <div className={reviewStyles.peringatanJudul}>
                  <AlertTriangle size={18} aria-hidden="true" /> Nota tidak terbaca
                </div>
                <span>Foto sudah tersimpan. Lengkapi kolom pengisian BBM secara manual.</span>
              </div>
            )}

            {errorSimpan && <div className={reviewStyles.errorBanner} role="alert">{errorSimpan}</div>}

            {belum.length > 0 && (
              <div className={reviewStyles.pemeriksaan} role="status">
                <span>{belum.length} kolom ditandai untuk diperiksa</span>
                <div className={reviewStyles.pemeriksaanAksi}>
                  <button type="button" className={reviewStyles.tombolSetujui} onClick={setujuiSemua}>
                    Setujui semua
                  </button>
                </div>
              </div>
            )}

            <div className={reviewStyles.panel}>
              <div className={reviewStyles.grid}>
                <Field label="Unit kendaraan" htmlFor="ocr-bbm-unit" wajib error={form.formState.errors.kendaraan_id?.message}>
                  <SelectInput id="ocr-bbm-unit" {...form.register('kendaraan_id')}>
                    <option value="">Pilih unit kendaraan</option>
                    {aktif.map((v) => (
                      <option key={v.kendaraan_id} value={v.kendaraan_id}>[{v.plat_nomor}] {v.nama_unit}</option>
                    ))}
                  </SelectInput>
                </Field>
                {ocrField('tanggal', 'Tanggal pengisian', form.formState.errors.tanggal?.message,
                  <TextInput
                    aria-label="Tanggal pengisian"
                    type="date"
                    {...form.register('tanggal')}
                    onChange={(e) => { form.register('tanggal').onChange(e); tandaiPeriksa('tanggal'); }}
                  />
                )}
              </div>

              <div className={reviewStyles.grid}>
                <Field
                  label="Odometer sebelumnya (km)"
                  htmlFor="ocr-bbm-odo-sebelum"
                  wajib
                  hint={lastOdo.data?.sumber === 'bbm' ? 'Dari pengisian BBM terakhir' : 'Dari odometer servis / unit'}
                  error={form.formState.errors.odometer_sebelum?.message}
                >
                  <TextInput
                    id="ocr-bbm-odo-sebelum"
                    inputMode="numeric"
                    {...form.register('odometer_sebelum', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
                  />
                </Field>
                {ocrField('odometer_baru', 'Odometer baru (km)', form.formState.errors.odometer_baru?.message,
                  <TextInput
                    aria-label="Odometer baru"
                    inputMode="numeric"
                    {...form.register('odometer_baru', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
                    onChange={(e) => { form.register('odometer_baru').onChange(e); tandaiPeriksa('odometer_baru'); }}
                  />
                )}
              </div>

              <div className={reviewStyles.gridTiga}>
                <Field label="Jenis BBM" htmlFor="ocr-bbm-jenis" wajib error={form.formState.errors.jenis_bbm?.message}>
                  <SelectInput
                    id="ocr-bbm-jenis"
                    {...form.register('jenis_bbm')}
                    onChange={(e) => {
                      const val = e.target.value;
                      form.setValue('jenis_bbm', val, { shouldDirty: true });
                      if (hargaMap[val]) form.setValue('harga_per_liter', hargaMap[val], { shouldDirty: true });
                    }}
                  >
                    {daftarBbm.map((nama) => <option key={nama} value={nama}>{nama}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Harga per liter" wajib error={form.formState.errors.harga_per_liter?.message}>
                  <MoneyInput
                    aria-label="Harga per liter"
                    nilai={hargaPerLiter}
                    padaUbah={(v) => form.setValue('harga_per_liter', v, { shouldDirty: true })}
                  />
                </Field>
                {ocrField('nominal', 'Nominal pengisian', form.formState.errors.nominal?.message,
                  <MoneyInput
                    aria-label="Nominal pengisian"
                    nilai={nominal}
                    padaUbah={(v) => { form.setValue('nominal', v, { shouldDirty: true }); tandaiPeriksa('nominal'); }}
                  />
                )}
              </div>

              <div className={formStyles.hasilCard}>
                <div className={formStyles.hasilItem}>
                  <span className={formStyles.hasilLabel}>Jumlah BBM otomatis</span>
                  <strong className={formStyles.hasilNilai}>
                    {estimasiLiter > 0 ? `${estimasiLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Liter` : '0 Liter'}
                  </strong>
                </div>
                <div className={formStyles.hasilItem}>
                  <span className={formStyles.hasilLabel}>Jarak tempuh</span>
                  <strong className={formStyles.hasilNilai}>{formatAngka(jarak)} km</strong>
                </div>
                <div className={formStyles.hasilItem}>
                  <span className={formStyles.hasilLabel}>Perbandingan</span>
                  <strong className={`${formStyles.hasilNilai} ${konsumsiKmPerLiter > 0 ? formStyles.hasilHighlight : ''}`}>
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

              <div className={reviewStyles.grid}>
                {ocrField('spbu', 'SPBU / Lokasi', form.formState.errors.spbu?.message,
                  <TextInput
                    aria-label="SPBU"
                    {...form.register('spbu')}
                    onChange={(e) => { form.register('spbu').onChange(e); tandaiPeriksa('spbu'); }}
                  />
                )}
                {ocrField('no_nota', 'Nomor nota', form.formState.errors.no_nota?.message,
                  <TextInput
                    aria-label="Nomor nota"
                    {...form.register('no_nota')}
                    onChange={(e) => { form.register('no_nota').onChange(e); tandaiPeriksa('no_nota'); }}
                  />
                )}
              </div>

              <Field label="Catatan" htmlFor="ocr-bbm-catatan" error={form.formState.errors.catatan?.message}>
                <TextArea id="ocr-bbm-catatan" {...form.register('catatan')} />
              </Field>
              {form.watch('tanggal') > hariIniIso() && (
                <Peringatan>Tanggal pengisian di masa depan. Periksa kembali isi nota.</Peringatan>
              )}
            </div>

            <div className={reviewStyles.aksi}>
              <div className={reviewStyles.aksiTotal}>
                <span className={reviewStyles.aksiTotalLabel}>
                  {estimasiLiter > 0 ? `${estimasiLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Liter` : 'Total'}
                </span>
                <span className={reviewStyles.aksiTotalNilai}>{formatRupiah(nominal)}</span>
              </div>
              <div className={reviewStyles.aksiTombol}>
                <Button varian="secondary" onClick={() => setDialogKeluar(true)} disabled={simpan.isPending}>
                  Keluar
                </Button>
                <Button
                  type="submit"
                  disabled={simpan.isPending || !form.watch('kendaraan_id') || !form.watch('tanggal')}
                >
                  {simpan.isPending ? 'Menyimpan…' : 'Simpan BBM'}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        buka={dialogKeluar}
        judul="Keluar sebelum menyimpan?"
        pesan="Catatan BBM belum disimpan. Keluar akan membuang foto nota sementara ini."
        labelKonfirmasi="Keluar dan buang foto"
        memuat={false}
        saatKonfirmasi={buangDraftLaluKeluar}
        saatTutup={() => setDialogKeluar(false)}
      />
    </div>
  );
}
