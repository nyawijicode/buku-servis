import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { ConfirmDialog } from '../../components/Dialog';
import { Peringatan } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { formatAngka, formatDate, formatOdometer, formatRupiah, formatWaktu } from '../../lib/format';
import { PhotoViewer } from '../receipts/PhotoViewer';
import type { AuthMe, FuelLogDetail, ReceiptImageResult } from '../../lib/types';
import { formatRasioBbm } from './fuelRatio';
import styles from '../transactions/TransactionDetailSheet.module.css';

interface Props {
  bbmLogId: string;
  padaTutup: () => void;
}

export function FuelDetailSheet({ bbmLogId, padaTutup }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const [konfirmasi, setKonfirmasi] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });

  const detail = useQuery({
    queryKey: ['fuel', 'get', bbmLogId],
    queryFn: () => rpc<FuelLogDetail>('fuel.get', { bbm_log_id: bbmLogId }),
    enabled: Boolean(bbmLogId),
  });

  const notaId = detail.data?.nota?.nota_id;
  const gambar = useQuery({
    queryKey: ['nota-gambar', notaId],
    queryFn: () => rpc<ReceiptImageResult>('receipts.getImage', { nota_id: notaId }),
    enabled: Boolean(notaId),
    retry: false,
  });

  const batalkan = useMutation({
    mutationFn: () => rpc<FuelLogDetail>('fuel.cancel', { bbm_log_id: bbmLogId }),
    onSuccess: async () => {
      setKonfirmasi(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fuel'] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      ]);
      tampil('Riwayat BBM dibatalkan.', 'sukses');
      padaTutup();
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Pembatalan gagal.', 'error'),
  });

  return (
    <>
      <Sheet buka={Boolean(bbmLogId)} judul="Detail pengisian BBM" saatTutup={padaTutup}>
        {detail.isPending && <SkeletonList jumlah={4} />}
        {detail.isError && (
          <ErrorState
            pesan={detail.error instanceof ApiError ? detail.error.message : 'Gagal memuat detail.'}
            padaUlang={() => detail.refetch()}
          />
        )}
        {detail.isSuccess && (() => {
          const l = detail.data.log;
          return (
            <div className={styles.isi}>
              <div className={styles.unit}>
                <ChipPlat plat={l.plat_nomor} />
                <strong>{l.nama_unit}</strong>
              </div>
              <div className={`keterangan ${styles.meta}`}>
                <span>{formatDate(l.tanggal)} · {l.jenis_bbm}</span>
                <span>Odometer: {formatOdometer(l.odometer_sebelum)} → {formatOdometer(l.odometer_baru)} (+{formatAngka(l.jarak)} km)</span>
                {l.spbu && <span>SPBU: {l.spbu}</span>}
                {l.no_nota && <span>No. nota: {l.no_nota}</span>}
                <span>Dicatat {formatWaktu(l.created_at)}</span>
              </div>

              <div className={styles.ringkasan}>
                <div className={styles.barisRingkasan}>
                  <span className="keterangan">Harga per liter</span>
                  <span className="keterangan">{formatRupiah(l.harga_per_liter)}</span>
                </div>
                <div className={styles.barisRingkasan}>
                  <span className="keterangan">Jumlah liter</span>
                  <span className="keterangan">{l.liter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L</span>
                </div>
                <div className={styles.barisRingkasan}>
                  <span className="keterangan">Perbandingan BBM</span>
                  <strong>
                    {(() => {
                      const r = formatRasioBbm(l.konsumsi_km_per_liter, l.jenis, l.jenis_bbm);
                      return `${r.rasioTeks} (${r.penjelasan})${r.labelStatus ? ` · ${r.labelStatus}` : ''}`;
                    })()}
                  </strong>
                </div>
                <div className={`${styles.barisRingkasan} ${styles.total}`}>
                  <span>Nominal pengisian</span>
                  <span>{formatRupiah(l.nominal)}</span>
                </div>
              </div>

              {l.catatan && <p className="keterangan">Catatan: {l.catatan}</p>}

              {notaId && (
                <div className={styles.nota}>
                  <strong>Foto nota</strong>
                  {gambar.isPending && <div className="skeleton" style={{ height: 220 }} />}
                  {gambar.isError && <EmptyState judul="Foto nota tidak dapat dimuat" />}
                  {gambar.isSuccess && (
                    <div className={styles.foto}>
                      <PhotoViewer
                        src={`data:${gambar.data.mime_type};base64,${gambar.data.base64}`}
                        alt={`Foto nota ${gambar.data.nama_file}`}
                      />
                    </div>
                  )}
                </div>
              )}

              {l.status === 'Tersimpan' && (
                <div className={styles.aksi}>
                  <Button
                    varian="secondary"
                    onClick={() => { padaTutup(); navigate(`/bbm/catat/${l.bbm_log_id}`); }}
                  >
                    Ubah catatan
                  </Button>
                  {me.data?.user.role === 'admin' && (
                    <Button varian="danger" onClick={() => setKonfirmasi(true)}>
                      Batalkan
                    </Button>
                  )}
                </div>
              )}
              {l.status === 'Dibatalkan' && <Peringatan>Catatan ini dibatalkan dan tidak dihitung dalam laporan.</Peringatan>}
            </div>
          );
        })()}
      </Sheet>

      <ConfirmDialog
        buka={konfirmasi}
        judul="Batalkan riwayat BBM"
        pesan="Catatan BBM dibatalkan dan tidak dihitung lagi di laporan. Lanjutkan?"
        labelKonfirmasi="Batalkan"
        varian="danger"
        memuat={batalkan.isPending}
        saatKonfirmasi={() => batalkan.mutate()}
        saatTutup={() => setKonfirmasi(false)}
      />
    </>
  );
}
