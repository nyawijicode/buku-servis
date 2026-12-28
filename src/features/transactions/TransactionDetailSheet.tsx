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
import { formatDate, formatOdometer, formatRupiah, formatWaktu } from '../../lib/format';
import { PhotoViewer } from '../receipts/PhotoViewer';
import type { AuthMe, ReceiptImageResult, TransactionDetail } from '../../lib/types';
import styles from './TransactionDetailSheet.module.css';

interface Props {
  transaksiId: string;
  padaTutup: () => void;
}

export function TransactionDetailSheet({ transaksiId, padaTutup }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const [konfirmasi, setKonfirmasi] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });

  const detail = useQuery({
    queryKey: ['transaction', transaksiId],
    queryFn: () => rpc<TransactionDetail>('transactions.get', { transaksi_id: transaksiId }),
    enabled: Boolean(transaksiId),
  });

  const notaId = detail.data?.nota?.nota_id;
  const gambar = useQuery({
    queryKey: ['nota-gambar', notaId],
    queryFn: () => rpc<ReceiptImageResult>('receipts.getImage', { nota_id: notaId }),
    enabled: Boolean(notaId),
    retry: false,
  });

  const batalkan = useMutation({
    mutationFn: () => rpc<TransactionDetail>('transactions.cancel', { transaksi_id: transaksiId }),
    onSuccess: async () => {
      setKonfirmasi(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
        queryClient.invalidateQueries({ queryKey: ['transaction', transaksiId] }),
      ]);
      tampil('Transaksi dibatalkan.', 'sukses');
      padaTutup();
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Pembatalan gagal.', 'error'),
  });

  return (
    <>
      <Sheet buka={Boolean(transaksiId)} judul="Detail transaksi" saatTutup={padaTutup}>
        {detail.isPending && <SkeletonList jumlah={4} />}
        {detail.isError && (
          <ErrorState
            pesan={detail.error instanceof ApiError ? detail.error.message : 'Gagal memuat detail.'}
            padaUlang={() => detail.refetch()}
          />
        )}
        {detail.isSuccess && (() => {
          const t = detail.data.transaksi;
          return (
            <div className={styles.isi}>
              <div className={styles.unit}>
                <ChipPlat plat={t.plat_nomor} />
                <strong>{t.nama_unit}</strong>
              </div>
              <div className={`keterangan ${styles.meta}`}>
                <span>{formatDate(t.tanggal)} · {formatOdometer(t.odometer)}</span>
                {t.bengkel && <span>Bengkel: {t.bengkel}</span>}
                {t.no_nota && <span>No. nota: {t.no_nota}</span>}
                <span>Sumber: {t.sumber} · Dibuat {formatWaktu(t.created_at)}</span>
              </div>

              {detail.data.odometer_warning && (
                <Peringatan>Odometer lebih kecil dari catatan terakhir unit ini.</Peringatan>
              )}

              <div className={styles.daftarItem}>
                {detail.data.items.map((it, i) => (
                  <div className={styles.barisItem} key={it.detail_id || i}>
                    <div className={styles.itemKiri}>
                      <div>{it.qty} {it.nama_item} <span className="keterangan">({it.satuan})</span></div>
                      <div className="keterangan">{formatRupiah(it.harga_satuan)} × {it.qty}</div>
                    </div>
                    <strong className={styles.itemKanan}>{formatRupiah(it.subtotal)}</strong>
                  </div>
                ))}
              </div>

              <div className={styles.ringkasan}>
                <div className={styles.barisRingkasan}><span className="keterangan">Subtotal</span><span className="keterangan">{formatRupiah(t.subtotal)}</span></div>
                <div className={styles.barisRingkasan}><span className="keterangan">Diskon</span><span className="keterangan">− {formatRupiah(t.diskon)}</span></div>
                <div className={styles.barisRingkasan}><span className="keterangan">Biaya lain</span><span className="keterangan">+ {formatRupiah(t.biaya_lain)}</span></div>
                <div className={`${styles.barisRingkasan} ${styles.total}`}><span>Total</span><span>{formatRupiah(t.total)}</span></div>
              </div>

              {t.catatan && <p className="keterangan">Catatan: {t.catatan}</p>}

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

              {t.status === 'Tersimpan' && (
                <div className={styles.aksi}>
                  <Button
                    varian="secondary"
                    onClick={() => { padaTutup(); navigate(`/catat/manual/${t.transaksi_id}`); }}
                  >
                    Ubah transaksi
                  </Button>
                  {me.data?.user.role === 'admin' && (
                    <Button varian="danger" onClick={() => setKonfirmasi(true)}>
                      Batalkan transaksi
                    </Button>
                  )}
                </div>
              )}
              {t.status === 'Dibatalkan' && <Peringatan>Transaksi ini dibatalkan dan tidak dihitung dalam laporan.</Peringatan>}
            </div>
          );
        })()}
      </Sheet>

      <ConfirmDialog
        buka={konfirmasi}
        judul="Batalkan transaksi"
        pesan="Transaksi dibatalkan dan tidak dihitung lagi di laporan. Lanjutkan?"
        labelKonfirmasi="Batalkan transaksi"
        varian="danger"
        memuat={batalkan.isPending}
        saatKonfirmasi={() => batalkan.mutate()}
        saatTutup={() => setKonfirmasi(false)}
      />
    </>
  );
}
