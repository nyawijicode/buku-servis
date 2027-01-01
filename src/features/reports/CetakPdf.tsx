import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/States';
import { Sheet } from '../../components/Sheet';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { keFilterParams, type UrlFilters } from '../../lib/filters';
import { formatRupiah, periodeLabel } from '../../lib/format';
import type {
  ReportSummary, TransactionDetail, TransactionItem, TransactionListResult,
  Vehicle,
} from '../../lib/types';
import styles from './CetakPdf.module.css';

interface Props {
  buka: boolean;
  filter: UrlFilters;
  kendaraan: Vehicle[];
  appName: string;
  padaTutup: () => void;
}

export function CetakPdfDialog({ buka, filter, kendaraan, appName, padaTutup }: Props) {
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const [sertakanItem, setSertakanItem] = useState(false);
  const filterApi = keFilterParams(filter);

  const semua = useQuery({
    queryKey: ['transactions', 'all', filter.unit, filter.dari, filter.sampai, filter.jenis, filter.kategori, filter.user],
    queryFn: () => rpc<TransactionListResult>('transactions.list', { ...filterApi, all: true }),
    enabled: buka,
  });

  const ringkasan = useQuery({
    queryKey: ['reports', 'summary', filter.unit, filter.dari, filter.sampai, filter.jenis, filter.kategori, filter.user],
    queryFn: () => rpc<ReportSummary>('reports.summary', filterApi),
    enabled: buka,
  });

  const unduh = useMutation({
    mutationFn: async () => {
      const rows = semua.data?.items || [];
      let itemsByTransaction: Record<string, TransactionItem[]> | undefined;
      if (sertakanItem && rows.length) {
        const hasil = await Promise.all(rows.map((r) =>
          queryClient.fetchQuery({
            queryKey: ['transaction', r.transaksi_id],
            queryFn: () => rpc<TransactionDetail>('transactions.get', { transaksi_id: r.transaksi_id }),
            staleTime: 60_000,
          })
        ));
        itemsByTransaction = Object.fromEntries(hasil.map((h) => [h.transaksi.transaksi_id, h.items]));
      }
      const { cetakPdf } = await import('../../lib/pdf');
      cetakPdf({
        appName,
        periode: periodeLabel(filter.dari, filter.sampai),
        unitLabel: filter.unit.length
          ? filter.unit.map((id) => kendaraan.find((v) => v.kendaraan_id === id)?.nama_unit || id).join(', ')
          : 'Semua unit',
        rows: rows.map((r) => ({
          transaksi_id: r.transaksi_id,
          tanggal: r.tanggal,
          plat_nomor: r.plat_nomor,
          nama_unit: r.nama_unit,
          pekerjaan: r.pekerjaan,
          bengkel: r.bengkel,
          total: r.total,
        })),
        total: ringkasan.data?.total_biaya ?? rows.reduce((acc, r) => acc + r.total, 0),
        includeItems: sertakanItem,
        printedAt: new Date().toISOString(),
        itemsByTransaction,
      });
    },
    onSuccess: () => {
      padaTutup();
      tampil('PDF siap dicetak.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Gagal membuat PDF.', 'error'),
  });

  return (
    <Sheet buka={buka} judul="Cetak PDF" saatTutup={padaTutup}>
      <div className={styles.opsi}>
        <p className="keterangan">
          PDF mengikuti filter aktif: {periodeLabel(filter.dari, filter.sampai)},{' '}
          {filter.unit.length ? `${filter.unit.length} unit terpilih` : 'semua unit'}.
        </p>
        {semua.isPending && <div className="skeleton" style={{ height: 44 }} />}
        {semua.isError && <ErrorState pesan="Gagal memuat data untuk PDF." padaUlang={() => semua.refetch()} />}
        {semua.isSuccess && (
          <span className="keterangan">
            {semua.data.items.length} transaksi · total {formatRupiah(ringkasan.data?.total_biaya ?? semua.data.items.reduce((a, r) => a + r.total, 0))}
          </span>
        )}
        <label className={styles.centangbaris}>
          <input
            type="checkbox"
            checked={sertakanItem}
            onChange={(e) => setSertakanItem(e.target.checked)}
          />
          <span>Sertakan rincian item</span>
        </label>
        <div className={styles.aksi}>
          <Button varian="secondary" onClick={padaTutup} disabled={unduh.isPending}>Batal</Button>
          <Button
            onClick={() => unduh.mutate()}
            disabled={!semua.isSuccess || semua.data.items.length === 0 || unduh.isPending}
          >
            {unduh.isPending ? 'Menyiapkan…' : 'Unduh PDF'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
