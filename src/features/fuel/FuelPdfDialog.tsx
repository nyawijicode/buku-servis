import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { ErrorState } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { formatAngka, formatRupiah, periodeLabel } from '../../lib/format';
import type { FuelListResult, Vehicle } from '../../lib/types';
import type { FuelUrlFilters } from './FuelFilterSheet';
import styles from '../reports/CetakPdf.module.css';

interface Props {
  buka: boolean;
  filter: FuelUrlFilters;
  kendaraan: Vehicle[];
  appName: string;
  padaTutup: () => void;
}

export function FuelPdfDialog({ buka, filter, kendaraan, appName, padaTutup }: Props) {
  const { tampil } = pakaiToast();

  const semua = useQuery({
    queryKey: ['fuel', 'all', filter.unit, filter.dari, filter.sampai, filter.jenis, filter.jenisBbm, filter.user],
    queryFn: () => rpc<FuelListResult>('fuel.list', {
      kendaraan_ids: filter.unit,
      dari: filter.dari,
      sampai: filter.sampai,
      jenis: filter.jenis,
      jenis_bbm: filter.jenisBbm,
      created_by: filter.user || undefined,
      all: true,
    }),
    enabled: buka,
  });

  const unduh = useMutation({
    mutationFn: async () => {
      const data = semua.data;
      if (!data) return;
      const { cetakPdfBbm } = await import('../../lib/pdf');
      cetakPdfBbm({
        appName,
        periode: periodeLabel(filter.dari, filter.sampai),
        unitLabel: filter.unit.length
          ? filter.unit.map((id) => kendaraan.find((v) => v.kendaraan_id === id)?.nama_unit || id).join(', ')
          : 'Semua unit',
        rows: data.items,
        totalNominal: data.summary.total_nominal,
        totalLiter: data.summary.total_liter,
        totalJarak: data.summary.total_jarak,
        rataRataKmPerLiter: data.summary.rata_rata_km_per_liter,
        printedAt: new Date().toISOString(),
      });
    },
    onSuccess: () => {
      padaTutup();
      tampil('PDF riwayat BBM siap dicetak.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Gagal membuat PDF.', 'error'),
  });

  return (
    <Sheet buka={buka} judul="Cetak PDF Riwayat BBM" saatTutup={padaTutup}>
      <div className={styles.opsi}>
        <p className="keterangan">
          PDF mengikuti filter aktif: {periodeLabel(filter.dari, filter.sampai)},{' '}
          {filter.unit.length ? `${filter.unit.length} unit terpilih` : 'semua unit'}
          {filter.jenisBbm ? `, ${filter.jenisBbm}` : ''}.
        </p>
        {semua.isPending && <div className="skeleton" style={{ height: 44 }} />}
        {semua.isError && <ErrorState pesan="Gagal memuat data untuk PDF." padaUlang={() => semua.refetch()} />}
        {semua.isSuccess && (
          <span className="keterangan">
            {semua.data.items.length} pengisian · {formatAngka(semua.data.summary.total_liter)} L · rata-rata{' '}
            {formatAngka(semua.data.summary.rata_rata_km_per_liter)} km/L · total {formatRupiah(semua.data.summary.total_nominal)}
          </span>
        )}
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
