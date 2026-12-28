import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../../components/Button';
import { Field, MoneyInput, Peringatan, SelectInput, TextArea, TextInput } from '../../components/Field';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, requestId, rpc } from '../../lib/api';
import { formatAngka, formatRupiah, hariIniIso } from '../../lib/format';
import { transactionSchema, type FormTransaksi } from '../../lib/schemas';
import type {
  Category, SaveTransactionResult, TransactionDetail, Vehicle,
} from '../../lib/types';
import { ReceiptAttach } from '../receipts/ReceiptAttach';
import { ItemEditor } from './ItemEditor';
import styles from './TransactionFormPage.module.css';

export function TransactionFormPage() {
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
  const kategori = useQuery({ queryKey: ['categories'], queryFn: () => rpc<Category[]>('categories.list') });
  const detail = useQuery({
    queryKey: ['transaction', idEdit],
    queryFn: () => rpc<TransactionDetail>('transactions.get', { transaksi_id: idEdit }),
    enabled: Boolean(idEdit),
  });

  const aktif = useMemo(
    () => (kendaraan.data || []).filter((v) => v.status === 'Aktif'),
    [kendaraan.data]
  );
  const unitParam = params.get('unit') || '';
  const defaultValues = useMemo<FormTransaksi>(() => {
    const t = detail.data?.transaksi;
    return {
      kendaraan_id: t?.kendaraan_id || unitParam || (aktif.length === 1 ? aktif[0].kendaraan_id : ''),
      tanggal: t?.tanggal || hariIniIso(),
      odometer: t?.odometer ?? 0,
      bengkel: t?.bengkel || '',
      no_nota: t?.no_nota || '',
      items: detail.data?.items.length
        ? detail.data.items.map((it) => ({
            kategori_id: it.kategori_id,
            nama_item: it.nama_item,
            qty: it.qty,
            satuan: it.satuan,
            harga_satuan: it.harga_satuan,
          }))
        : [{ kategori_id: '', nama_item: '', qty: 1, satuan: 'pcs', harga_satuan: 0 }],
      diskon: t?.diskon || 0,
      biaya_lain: t?.biaya_lain || 0,
      catatan: t?.catatan || '',
      nota_id: t?.nota_id || '',
    };
  }, [detail.data, aktif, unitParam]);

  const form = useForm<FormTransaksi>({
    resolver: zodResolver(transactionSchema),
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

  const simpan = useMutation({
    mutationFn: (nilai: FormTransaksi) => rpc<SaveTransactionResult>('transactions.save', {
      request_id: tokenSimpan.current,
      transaksi_id: idEdit,
      ...nilai,
      items: nilai.items.map((it) => ({
        ...it,
        subtotal: it.qty * it.harga_satuan,
      })),
      sumber: 'Manual',
      nota_id: notaId || undefined,
    }),
    onSuccess: async (hasil) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
        queryClient.invalidateQueries({ queryKey: ['transaction', idEdit] }),
      ]);
      tampil(idEdit ? 'Transaksi diperbarui.' : 'Transaksi tersimpan.', 'sukses');
      navigate(`/riwayat/${hasil.transaction.transaksi.transaksi_id}${idEdit ? '' : '?baru=1'}`);
    },
    onError: (err) => {
      setErrorSimpan(
        err instanceof ApiError && err.code !== 'SERVER'
          ? err.message
          : 'Belum tersimpan. Periksa koneksi lalu coba lagi.'
      );
    },
  });

  const items = form.watch('items');
  const subtotal = items.reduce((acc, it) => acc + (Number(it.qty) || 0) * (Number(it.harga_satuan) || 0), 0);
  const diskon = Number(form.watch('diskon')) || 0;
  const biayaLain = Number(form.watch('biaya_lain')) || 0;
  const total = subtotal - diskon + biayaLain;
  const unitTerpilih = aktif.find((v) => v.kendaraan_id === form.watch('kendaraan_id'))
    || (kendaraan.data || []).find((v) => v.kendaraan_id === form.watch('kendaraan_id'));
  const odometer = Number(form.watch('odometer')) || 0;
  const peringatanOdometer = Boolean(
    unitTerpilih && odometer > 0 &&
    odometer < unitTerpilih.odometer_terakhir &&
    !(idEdit && odometer === detail.data?.transaksi.odometer)
  );

  if (idEdit && detail.isPending) return <SkeletonList jumlah={4} />;
  if (idEdit && detail.isError) {
    return (
      <ErrorState
        pesan={detail.error instanceof ApiError ? detail.error.message : 'Gagal memuat transaksi.'}
        padaUlang={() => detail.refetch()}
      />
    );
  }
  if ((kendaraan.isPending && !idEdit) || kategori.isPending) return <SkeletonList jumlah={4} />;
  if (kendaraan.isError || kategori.isError) return <ErrorState pesan="Gagal memuat data pendukung." padaUlang={() => { kendaraan.refetch(); kategori.refetch(); }} />;

  return (
    <form className={styles.wadah} onSubmit={form.handleSubmit((v) => { setErrorSimpan(''); simpan.mutate(v); })}>
      <div className={styles.kepala}>
        <Button varian="ghost" ikon onClick={() => navigate(-1)} aria-label="Kembali">
          <ArrowLeft size={20} />
        </Button>
        <h1>{idEdit ? 'Ubah transaksi' : 'Catat servis manual'}</h1>
      </div>

      {errorSimpan && <div className={styles.errorBanner} role="alert">{errorSimpan}</div>}
      {Object.keys(form.formState.errors).length > 0 && !errorSimpan && (
        <div className={styles.errorBanner} role="alert">
          Periksa isian yang ditandai sebelum menyimpan.
        </div>
      )}

      <div className={styles.panel}>
        <div className={styles.grid}>
          <Field label="Unit kendaraan" htmlFor="kendaraan_id" wajib error={form.formState.errors.kendaraan_id?.message}>
            <SelectInput id="kendaraan_id" {...form.register('kendaraan_id')} disabled={Boolean(idEdit)}>
              <option value="">Pilih unit kendaraan</option>
              {(idEdit ? kendaraan.data || [] : aktif).map((v) => (
                <option key={v.kendaraan_id} value={v.kendaraan_id}>
                  [{v.plat_nomor}] {v.nama_unit}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Tanggal servis" htmlFor="tanggal" wajib error={form.formState.errors.tanggal?.message}>
            <TextInput id="tanggal" type="date" {...form.register('tanggal')} />
          </Field>
        </div>
        <div className={styles.grid}>
          <Field
            label="Odometer (km)"
            htmlFor="odometer"
            hint={unitTerpilih ? `Catatan terakhir: ${formatAngka(unitTerpilih.odometer_terakhir)} km` : undefined}
            error={form.formState.errors.odometer?.message}
          >
            <TextInput id="odometer" inputMode="numeric"
              {...form.register('odometer', { setValueAs: (v) => v === '' || v === null ? 0 : Number(v) })} />
          </Field>
          <Field label="Bengkel" htmlFor="bengkel" error={form.formState.errors.bengkel?.message}>
            <TextInput id="bengkel" placeholder="Nama bengkel" {...form.register('bengkel')} />
          </Field>
        </div>
        <Field label="Nomor nota" htmlFor="no_nota" error={form.formState.errors.no_nota?.message}>
          <TextInput id="no_nota" placeholder="Opsional" {...form.register('no_nota')} />
        </Field>
        {peringatanOdometer && (
          <Peringatan>
            Odometer lebih kecil dari catatan terakhir ({formatAngka(unitTerpilih!.odometer_terakhir)} km).
            Tetap boleh disimpan jika berasal dari nota lama.
          </Peringatan>
        )}
      </div>

      <div className={styles.panel}>
        <ItemEditor form={form} kategori={kategori.data || []} />
        <div className={styles.gridTiga}>
          <Field label="Diskon" error={form.formState.errors.diskon?.message}>
            <MoneyInput
              aria-label="Diskon"
              nilai={diskon}
              padaUbah={(v) => form.setValue('diskon', v, { shouldDirty: true })}
            />
          </Field>
          <Field label="Biaya lain" error={form.formState.errors.biaya_lain?.message}>
            <MoneyInput
              aria-label="Biaya lain"
              nilai={biayaLain}
              padaUbah={(v) => form.setValue('biaya_lain', v, { shouldDirty: true })}
            />
          </Field>
          <Field label="Catatan" htmlFor="catatan" error={form.formState.errors.catatan?.message}>
            <TextArea id="catatan" placeholder="Opsional" {...form.register('catatan')} />
          </Field>
        </div>
        <div className={styles.ringkasan}>
          <div className={styles.barisRingkasan}><span>Subtotal item</span><span>{formatRupiah(subtotal)}</span></div>
          <div className={styles.barisRingkasan}><span>Diskon</span><span>− {formatRupiah(diskon)}</span></div>
          <div className={styles.barisRingkasan}><span>Biaya lain</span><span>+ {formatRupiah(biayaLain)}</span></div>
          <div className={`${styles.barisRingkasan} ${styles.total}`}><span>Total</span><span>{formatRupiah(total)}</span></div>
        </div>
      </div>

      <ReceiptAttach
        notaId={notaId}
        namaFile={namaFile}
        padaUbah={(idBaru, nama) => { setNotaId(idBaru); setNamaFile(nama); }}
        nonaktif={simpan.isPending}
      />

      <div className={styles.aksi}>
        <Button varian="secondary" onClick={() => navigate(-1)} disabled={simpan.isPending}>Batal</Button>
        <Button type="submit" disabled={simpan.isPending}>
          {simpan.isPending ? 'Menyimpan…' : 'Simpan transaksi'}
        </Button>
      </div>
    </form>
  );
}
