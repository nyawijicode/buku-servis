import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/Dialog';
import { Field, MoneyInput, SelectInput, TextArea, TextInput } from '../../components/Field';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, requestId, rpc } from '../../lib/api';
import { formatRupiah, hariIniIso } from '../../lib/format';
import { gsap, reducedMotion, useGSAP } from '../../lib/motion';
import { transactionSchema, type FormTransaksi } from '../../lib/schemas';
import type {
  Category, ParsedReceipt, ReceiptImageResult, SaveTransactionResult, Vehicle,
} from '../../lib/types';
import { ItemEditor } from '../transactions/ItemEditor';
import { OcrField } from './OcrField';
import { PhotoViewer } from './PhotoViewer';
import styles from './OcrReviewPage.module.css';

function isoTanggal(s: string): string {
  const t = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    const tahun = m[3].length === 2 ? '20' + m[3] : m[3];
    const mm = m[2].padStart(2, '0');
    const dd = m[1].padStart(2, '0');
    return `${tahun}-${mm}-${dd}`;
  }
  return '';
}

function angkaDariTeks(s: string): number {
  const bersih = String(s || '').replace(/[^\d]/g, '');
  return bersih ? Number(bersih) : 0;
}

function nilaiAwal(parsed: ParsedReceipt, unitId: string): FormTransaksi {
  const items = parsed.items.length
    ? parsed.items.map((it) => ({
        kategori_id: it.kategori_id || '',
        nama_item: it.nama_item || '',
        qty: it.qty || 1,
        satuan: it.satuan || 'pcs',
        harga_satuan: it.harga_satuan || 0,
      }))
    : [{ kategori_id: '', nama_item: '', qty: 1, satuan: 'pcs', harga_satuan: 0 }];
  return {
    kendaraan_id: unitId,
    tanggal: isoTanggal(parsed.fields.tanggal),
    odometer: angkaDariTeks(parsed.fields.odometer),
    bengkel: parsed.fields.bengkel || '',
    no_nota: parsed.fields.no_nota || '',
    items,
    diskon: 0,
    biaya_lain: 0,
    catatan: '',
  };
}

/** Kunci kolom yang berasal dari OCR dan perlu dicentang/diedit pengguna. */
function kunciPerluDiperiksa(parsed: ParsedReceipt): string[] {
  const daftar: string[] = [];
  if (isoTanggal(parsed.fields.tanggal)) daftar.push('tanggal');
  if (parsed.fields.bengkel) daftar.push('bengkel');
  if (parsed.fields.no_nota) daftar.push('no_nota');
  if (angkaDariTeks(parsed.fields.odometer) > 0) daftar.push('odometer');
  parsed.items.forEach((it, i) => {
    if (it.nama_item) daftar.push(`items.${i}.nama_item`);
    if (it.harga_satuan > 0) daftar.push(`items.${i}.harga_satuan`);
    if (it.qty > 1) daftar.push(`items.${i}.qty`);
    if (it.kategori_id) daftar.push(`items.${i}.kategori_id`);
  });
  return daftar;
}

export function OcrReviewPage() {
  const { notaId = '' } = useParams();
  const [params] = useSearchParams();
  const unitParam = params.get('unit') || '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const wadahRef = useRef<HTMLDivElement>(null);
  const tokenSimpan = useRef(requestId());
  const blokirKeluar = useRef(true);
  const [dialogKeluar, setDialogKeluar] = useState(false);
  const [totalDicek, setTotalDicek] = useState(false);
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
  const kategori = useQuery({ queryKey: ['categories'], queryFn: () => rpc<Category[]>('categories.list') });

  const parsed = gambar.data?.parsed;
  const form = useForm<FormTransaksi>({
    resolver: zodResolver(transactionSchema),
    defaultValues: nilaiAwal(parsed || { fields: { tanggal: '', bengkel: '', no_nota: '', odometer: '', total_nota: null }, items: [], subtotal_item: 0, total_cocok: true }, unitParam),
  });

  useEffect(() => {
    if (!gambar.isSuccess || !parsed) return;
    form.reset(nilaiAwal(parsed, unitParam || form.getValues('kendaraan_id')));
    const kunci = kunciPerluDiperiksa(parsed);
    daftarKunci.current = kunci;
    setDiperiksa({});
    setTotalDicek(false);
  }, [gambar.isSuccess, gambar.data, parsed, unitParam, form]);

  const { contextSafe } = useGSAP(() => {
    if (!gambar.isSuccess || reducedMotion() || !wadahRef.current) return;
    const elemen = wadahRef.current.querySelectorAll('[data-field]');
    if (elemen.length) gsap.fromTo(elemen, { opacity: 0.6 }, { opacity: 1, stagger: 0.03, duration: 0.18 });
  }, { scope: wadahRef, dependencies: [gambar.isSuccess] });

  const tandaiPeriksa: (kunci: string) => void = contextSafe((kunci: string) => {
    setDiperiksa((s) => ({ ...s, [kunci]: true }));
    const el = wadahRef.current?.querySelector<HTMLElement>(`[data-garis="${kunci}"]`);
    if (el && !reducedMotion()) gsap.to(el, { scaleY: 0, duration: 0.16 });
  });

  const padaUbahBidang = useCallback((kunci: string) => {
    if (diperiksa[kunci]) return;
    tandaiPeriksa(kunci);
  }, [diperiksa, tandaiPeriksa]);

  const belum = daftarKunci.current.filter((k) => !diperiksa[k]);

  const setujuiSemua = () => {
    const semua: Record<string, boolean> = {};
    for (const k of daftarKunci.current) semua[k] = true;
    setDiperiksa((s) => ({ ...s, ...semua }));
  };

  const lompatKeBelum = () => {
    const kunci = belum[0];
    if (!kunci) return;
    const wadah = wadahRef.current?.querySelector<HTMLElement>(`[data-field="${kunci}"]`);
    const input = wadah?.querySelector<HTMLElement>('input, select, textarea');
    wadah?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
    if (input) {
      input.focus({ preventScroll: true });
      if (!reducedMotion()) {
        gsap.fromTo(input, { x: -6 }, { x: 0, duration: 0.2, ease: 'power2.out' });
      }
    }
  };

  // Konfirmasi saat keluar sebelum simpan (tombol kembali browser / tutup tab).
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
    try {
      await rpc('receipts.discard', { nota_id: notaId });
    } catch {
      // Draft tetap dibersihkan trigger harian jika server tidak merespons.
    }
    navigate('/catat', { replace: true });
  };

  const simpan = useMutation({
    mutationFn: (nilai: FormTransaksi) => rpc<SaveTransactionResult>('transactions.save', {
      request_id: tokenSimpan.current,
      ...nilai,
      items: nilai.items.map((it) => ({ ...it, subtotal: it.qty * it.harga_satuan })),
      sumber: 'OCR',
      nota_id: notaId,
      ocr_reviewed: true,
      ocr_receipt_total: parsed?.fields.total_nota ?? null,
      ocr_total_checked: totalDicek,
    }),
    onSuccess: async (hasil) => {
      blokirKeluar.current = false;
      setSudahDisimpan(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      ]);
      tampil('Transaksi tersimpan.', 'sukses');
      navigate(`/riwayat/${hasil.transaction.transaksi.transaksi_id}?baru=1`, { replace: true });
    },
    onError: (err) => {
      const pesan = err instanceof ApiError && err.code !== 'SERVER'
        ? err.message
        : 'Belum tersimpan. Periksa koneksi lalu coba lagi.';
      setErrorSimpan(pesan);
      const pertama = Object.keys(form.formState.errors)[0];
      if (pertama) {
        const el = wadahRef.current?.querySelector<HTMLElement>(`[data-field="${pertama}"] input, [data-field="${pertama}"] select`);
        el?.focus();
      }
    },
  });

  const items = form.watch('items');
  const subtotal = items.reduce((acc, it) => acc + (Number(it.qty) || 0) * (Number(it.harga_satuan) || 0), 0);
  const diskon = Number(form.watch('diskon')) || 0;
  const biayaLain = Number(form.watch('biaya_lain')) || 0;
  const total = subtotal - diskon + biayaLain;
  const totalNota = parsed?.fields.total_nota ?? null;
  const adaSelisih = totalNota !== null && totalNota > 0 && total !== totalNota;
  const totalBoleh = !adaSelisih || totalDicek;
  const tanggalDepan = Boolean(form.watch('tanggal') && form.watch('tanggal') > hariIniIso());
  const nominalNol = total <= 0;
  const ocrGagal = gambar.data && gambar.data.nota.ocr_status !== 'Berhasil';
  const aktif = (kendaraan.data || []).filter((v) => v.status === 'Aktif');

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

  const padaKirim = form.handleSubmit((nilai) => {
    setErrorSimpan('');
    if (!totalBoleh) {
      tampil('Cocokkan total atau centang "Saya sudah cek, angkanya benar".', 'error');
      return;
    }
    simpan.mutate(nilai);
  }, () => {
    setErrorSimpan('');
    const pertama = Object.keys(form.formState.errors)[0];
    if (pertama) {
      const el = wadahRef.current?.querySelector<HTMLElement>(`[data-field="${pertama}"] input, [data-field="${pertama}"] select`);
      el?.focus();
      if (el && !reducedMotion()) gsap.fromTo(el, { x: -6 }, { x: 0, duration: 0.2 });
    }
  });

  return (
    <div className={styles.wadah} ref={wadahRef}>
      <div className={styles.kepala}>
        <Button varian="ghost" ikon onClick={() => setDialogKeluar(true)} aria-label="Keluar dari periksa nota">
          <ArrowLeft size={20} />
        </Button>
        <h1 className={styles.judul}>Periksa nota</h1>
      </div>

      {gambar.isPending && <SkeletonList jumlah={5} />}
      {gambar.isError && (
        <ErrorState
          pesan={gambar.error instanceof ApiError ? gambar.error.message : 'Foto nota tidak dapat dimuat.'}
          padaUlang={() => gambar.refetch()}
        />
      )}

      {gambar.isSuccess && (
        <div className={styles.kolom}>
          <section className={styles.kolomNota} aria-label="Foto nota">
            <div className={styles.kepalaNota}>
              <div className={styles.judulNota}>
                <h2 className={styles.judulBagian}>Foto nota</h2>
                <span className={styles.namaNota} title={gambar.data.nama_file}>{gambar.data.nama_file}</span>
              </div>
              <span className={`${styles.statusOcr} ${ocrGagal ? styles.statusGagal : ''}`}>
                {gambar.data.nota.ocr_status}
              </span>
            </div>
            <div className={styles.foto}>
              <PhotoViewer
                src={`data:${gambar.data.mime_type};base64,${gambar.data.base64}`}
                alt={`Foto nota ${gambar.data.nama_file}`}
              />
            </div>
            <p className={styles.petunjukNota}>Geser atau perbesar foto untuk mencocokkan angka dengan kolom hasil baca.</p>
          </section>

          <form className={styles.form} onSubmit={padaKirim}>
            <div className={styles.kepalaForm}>
              <h2 className={styles.judulBagian}>Hasil baca nota</h2>
              <p className={styles.subBagian}>
                {ocrGagal ? 'Isi data secara manual sesuai nota.' : 'Periksa kolom bertanda kuning sebelum menyimpan.'}
              </p>
            </div>

            {ocrGagal && (
              <div className={styles.peringatan} role="status">
                <div className={styles.peringatanJudul}>
                  <AlertTriangle size={18} aria-hidden="true" /> Nota tidak terbaca
                </div>
                <span>Nota tidak terbaca. Foto sudah tersimpan, isi datanya manual.</span>
              </div>
            )}

            {errorSimpan && <div className={styles.errorBanner} role="alert">{errorSimpan}</div>}

            {belum.length > 0 && (
              <div className={styles.pemeriksaan} role="status">
                <span>{belum.length} kolom ditandai untuk diperiksa</span>
                <div className={styles.pemeriksaanAksi}>
                  <button type="button" className={styles.tombolLompat} onClick={lompatKeBelum}>
                    Periksa satu-satu
                  </button>
                  <button type="button" className={styles.tombolSetujui} onClick={setujuiSemua}>
                    Setujui semua
                  </button>
                </div>
              </div>
            )}

            <div className={styles.panel}>
              <h3 className={styles.judulPanel}>Informasi transaksi</h3>
              <div className={styles.grid}>
                <Field label="Unit kendaraan" htmlFor="ocr-unit" wajib error={form.formState.errors.kendaraan_id?.message}>
                  <SelectInput id="ocr-unit" {...form.register('kendaraan_id')}>
                    <option value="">Pilih unit kendaraan</option>
                    {aktif.map((v) => (
                      <option key={v.kendaraan_id} value={v.kendaraan_id}>[{v.plat_nomor}] {v.nama_unit}</option>
                    ))}
                  </SelectInput>
                </Field>
                {ocrField('tanggal', 'Tanggal servis', form.formState.errors.tanggal?.message,
                  <TextInput
                    aria-label="Tanggal servis"
                    type="date"
                    {...form.register('tanggal')}
                    onChange={(e) => { form.register('tanggal').onChange(e); padaUbahBidang('tanggal'); }}
                  />
                )}
              </div>
              <div className={styles.grid}>
                {ocrField('odometer', 'Odometer (km)', form.formState.errors.odometer?.message,
                  <TextInput
                    aria-label="Odometer"
                    inputMode="numeric"
                    {...form.register('odometer', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })}
                    onChange={(e) => { form.register('odometer').onChange(e); padaUbahBidang('odometer'); }}
                  />
                )}
                {ocrField('bengkel', 'Bengkel', form.formState.errors.bengkel?.message,
                  <TextInput
                    aria-label="Bengkel"
                    {...form.register('bengkel')}
                    onChange={(e) => { form.register('bengkel').onChange(e); padaUbahBidang('bengkel'); }}
                  />
                )}
              </div>
              {ocrField('no_nota', 'Nomor nota', form.formState.errors.no_nota?.message,
                <TextInput
                  aria-label="Nomor nota"
                  {...form.register('no_nota')}
                  onChange={(e) => { form.register('no_nota').onChange(e); padaUbahBidang('no_nota'); }}
                />
              )}
              {tanggalDepan && (
                <div className={styles.peringatan} role="status">
                  Tanggal servis di masa depan. Periksa kembali isi nota.
                </div>
              )}
            </div>

            <div className={styles.panel}>
              <ItemEditor
                form={form}
                kategori={kategori.data || []}
                padaUbahBidang={padaUbahBidang}
                renderField={(kunci, label, error, children) =>
                  kunci.startsWith('items.')
                    ? ocrField(kunci, label, error, children)
                    : null}
              />
              <div className={styles.gridTiga}>
                <div data-field="diskon">
                  <span className={styles.label}>Diskon</span>
                  <MoneyInput
                    aria-label="Diskon"
                    nilai={diskon}
                    padaUbah={(v) => form.setValue('diskon', v, { shouldDirty: true })}
                  />
                </div>
                <div data-field="biaya_lain">
                  <span className={styles.label}>Biaya lain</span>
                  <MoneyInput
                    aria-label="Biaya lain"
                    nilai={biayaLain}
                    padaUbah={(v) => form.setValue('biaya_lain', v, { shouldDirty: true })}
                  />
                </div>
                <div data-field="catatan">
                  <label className={styles.label} htmlFor="ocr-catatan">Catatan</label>
                  <TextArea id="ocr-catatan" {...form.register('catatan')} />
                </div>
              </div>
              <div className={styles.ringkasan}>
                <div className={styles.barisRingkasan}><span>Subtotal item</span><span>{formatRupiah(subtotal)}</span></div>
                <div className={styles.barisRingkasan}><span>Diskon</span><span>− {formatRupiah(diskon)}</span></div>
                <div className={styles.barisRingkasan}><span>Biaya lain</span><span>+ {formatRupiah(biayaLain)}</span></div>
                <div className={`${styles.barisRingkasan} ${styles.total}`}><span>Total</span><span>{formatRupiah(total)}</span></div>
              </div>
            </div>

            {(adaSelisih || nominalNol) && (
              <div className={styles.peringatan} role="status">
                {adaSelisih && (
                  <>
                    <strong>Selisih total</strong>
                    <span>Jumlah item {formatRupiah(total)}, total di nota {formatRupiah(totalNota)}.</span>
                    <label className={styles.centangbaris}>
                      <input
                        type="checkbox"
                        checked={totalDicek}
                        onChange={(e) => setTotalDicek(e.target.checked)}
                      />
                      <span>Saya sudah cek, angkanya benar</span>
                    </label>
                  </>
                )}
                {nominalNol && <span>Nominal masih nol. Isi harga dan jumlah item sebelum menyimpan.</span>}
              </div>
            )}

            <div className={styles.aksi}>
              <div className={styles.aksiTotal}>
                <span className={styles.aksiTotalLabel}>Total ({items.length} item)</span>
                <span className={styles.aksiTotalNilai}>{formatRupiah(total)}</span>
              </div>
              <div className={styles.aksiTombol}>
                <Button varian="secondary" onClick={() => setDialogKeluar(true)} disabled={simpan.isPending}>
                  Keluar
                </Button>
                <Button
                  type="submit"
                  disabled={simpan.isPending || !totalBoleh || !form.watch('kendaraan_id') || !form.watch('tanggal')}
                >
                  {simpan.isPending ? 'Menyimpan…' : 'Simpan transaksi'}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        buka={dialogKeluar}
        judul="Keluar sebelum menyimpan?"
        pesan="Hasil baca nota belum disimpan sebagai transaksi. Keluar akan membuang foto sementara ini."
        labelKonfirmasi="Keluar dan buang foto"
        memuat={false}
        saatKonfirmasi={buangDraftLaluKeluar}
        saatTutup={() => setDialogKeluar(false)}
      />
    </div>
  );
}
