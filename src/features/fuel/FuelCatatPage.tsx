import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, PenLine } from 'lucide-react';
import { Button } from '../../components/Button';
import { Field, SelectInput } from '../../components/Field';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { ApiError, rpc } from '../../lib/api';
import type { UploadReceiptResult, Vehicle } from '../../lib/types';
import { ReceiptPicker } from '../receipts/ReceiptPicker';
import styles from '../transactions/CatatPage.module.css';

export function FuelCatatPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const daftar = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => rpc<Vehicle[]>('vehicles.list'),
  });
  const aktif = (daftar.data || []).filter((v) => v.status === 'Aktif');
  const [unitId, setUnitId] = useState(params.get('unit') || '');

  useEffect(() => {
    if (!unitId && aktif.length === 1) setUnitId(aktif[0].kendaraan_id);
  }, [aktif, unitId]);

  const pilihUnit = (id: string) => {
    setUnitId(id);
    const next = new URLSearchParams(params);
    if (id) next.set('unit', id);
    setParams(next, { replace: true });
  };

  const padaUploadSelesai = (hasil: UploadReceiptResult) => {
    try {
      sessionStorage.setItem(`nota:${hasil.nota.nota_id}`, JSON.stringify(hasil.parsed));
    } catch {
      /* abaikan bila sessionStorage tidak tersedia */
    }
    navigate(`/bbm/periksa/${hasil.nota.nota_id}?unit=${encodeURIComponent(unitId)}`);
  };

  return (
    <section className={styles.wadah}>
      <h1>Catat pengisian BBM</h1>

      {daftar.isPending && <SkeletonList jumlah={2} />}
      {daftar.isError && (
        <ErrorState
          pesan={daftar.error instanceof ApiError ? daftar.error.message : 'Gagal memuat unit.'}
          padaUlang={() => daftar.refetch()}
        />
      )}
      {daftar.isSuccess && aktif.length === 0 && (
        <EmptyState
          judul="Belum ada unit"
          keterangan="Tambahkan motor atau mobil pertama."
          aksi={<Button onClick={() => navigate('/unit')}>Tambah unit</Button>}
        />
      )}

      {aktif.length > 0 && (
        <>
          <div className={styles.panel}>
            <Field label="Unit kendaraan" htmlFor="unit-catat-bbm" wajib>
              <SelectInput
                id="unit-catat-bbm"
                value={unitId}
                onChange={(e) => pilihUnit(e.target.value)}
              >
                <option value="">Pilih unit kendaraan</option>
                {aktif.map((v) => (
                  <option key={v.kendaraan_id} value={v.kendaraan_id}>
                    [{v.plat_nomor}] {v.nama_unit}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>

          <div className={styles.panel}>
            <h2 className={styles.judul}>Catat manual</h2>
            <p className={styles.keterangan}>
              Isi odometer baru, nominal pengisian, dan tanggal secara manual. Foto nota tetap bisa dilampirkan tanpa OCR.
            </p>
            <div className={styles.aksi}>
              <Button
                disabled={!unitId}
                onClick={() => navigate(`/bbm/catat/manual?unit=${encodeURIComponent(unitId)}`)}
              >
                <PenLine size={17} aria-hidden="true" /> Isi form manual <ArrowRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className={styles.panel}>
            <h2 className={styles.judul}>Dari foto nota / struk SPBU</h2>
            <p className={styles.keterangan}>
              Foto struk dibaca otomatis, lalu Anda memeriksa tanggal, odometer, dan nominal sebelum menyimpan.
            </p>
            {unitId ? (
              <ReceiptPicker padaSelesai={padaUploadSelesai} />
            ) : (
              <p className={styles.keterangan}>Pilih unit kendaraan terlebih dahulu untuk memulai.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
