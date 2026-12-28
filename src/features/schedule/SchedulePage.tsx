import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CalendarClock, CheckCircle2, Clock, Plus, Settings2 } from 'lucide-react';
import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { Field, TextInput } from '../../components/Field';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { ApiError, rpc } from '../../lib/api';
import { formatAngka, formatDate, formatOdometer } from '../../lib/format';
import type { Transaction, TransactionListResult, Vehicle } from '../../lib/types';
import styles from './SchedulePage.module.css';

interface IntervalConfig {
  motorKm: number;
  motorHari: number;
  mobilKm: number;
  mobilHari: number;
}

const KUNCI_INTERVAL = 'buku_servis_interval_v1';
const DEFAULT_INTERVAL: IntervalConfig = {
  motorKm: 2000,
  motorHari: 60,
  mobilKm: 5000,
  mobilHari: 180,
};

function bacaInterval(): IntervalConfig {
  try {
    const mentah = localStorage.getItem(KUNCI_INTERVAL);
    if (!mentah) return DEFAULT_INTERVAL;
    const p = JSON.parse(mentah) as Partial<IntervalConfig>;
    return {
      motorKm: Number(p.motorKm) >= 500 ? Number(p.motorKm) : DEFAULT_INTERVAL.motorKm,
      motorHari: Number(p.motorHari) >= 14 ? Number(p.motorHari) : DEFAULT_INTERVAL.motorHari,
      mobilKm: Number(p.mobilKm) >= 500 ? Number(p.mobilKm) : DEFAULT_INTERVAL.mobilKm,
      mobilHari: Number(p.mobilHari) >= 14 ? Number(p.mobilHari) : DEFAULT_INTERVAL.mobilHari,
    };
  } catch {
    return DEFAULT_INTERVAL;
  }
}

type StatusJadwal = 'lewat' | 'segera' | 'belum' | 'aman';

const PRIORITAS: Record<StatusJadwal, number> = {
  lewat: 0,
  segera: 1,
  belum: 2,
  aman: 3,
};

function selisihHari(tanggalIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalIso)) return null;
  const [y, m, d] = tanggalIso.split('-').map(Number);
  const tgl = new Date(y, m - 1, d);
  const sekarang = new Date();
  const hariIni = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate());
  return Math.max(0, Math.round((hariIni.getTime() - tgl.getTime()) / 86_400_000));
}

export function SchedulePage() {
  const navigate = useNavigate();
  const [interval, setInterval] = useState<IntervalConfig>(bacaInterval);
  const [aturBuka, setAturBuka] = useState(false);

  const kendaraan = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => rpc<Vehicle[]>('vehicles.list'),
  });
  const transaksi = useQuery({
    queryKey: ['transactions', 'all-schedule'],
    queryFn: () => rpc<TransactionListResult>('transactions.list', { all: true }),
  });

  const ubahInterval = (kunci: keyof IntervalConfig, nilai: number) => {
    const aman = Math.max(kunci.endsWith('Km') ? 500 : 14, Math.round(nilai) || 0);
    const baru = { ...interval, [kunci]: aman };
    setInterval(baru);
    try {
      localStorage.setItem(KUNCI_INTERVAL, JSON.stringify(baru));
    } catch {
      // Abaikan jika localStorage tidak tersedia.
    }
  };

  const itemJadwal = useMemo(() => {
    const unitAktif = (kendaraan.data || []).filter((v) => v.status === 'Aktif');
    const terakhirPerUnit = new Map<string, Transaction>();
    for (const t of transaksi.data?.items || []) {
      const ada = terakhirPerUnit.get(t.kendaraan_id);
      if (!ada || t.tanggal > ada.tanggal) {
        terakhirPerUnit.set(t.kendaraan_id, t);
      }
    }

    return unitAktif.map((u) => {
      const last = terakhirPerUnit.get(u.kendaraan_id);
      const batasKm = u.jenis === 'Motor' ? interval.motorKm : interval.mobilKm;
      const batasHari = u.jenis === 'Motor' ? interval.motorHari : interval.mobilHari;

      if (!last) {
        return {
          unit: u,
          last: null,
          batasKm,
          batasHari,
          hariSejak: null as number | null,
          jarakSejak: 0,
          persen: 0,
          status: 'belum' as StatusJadwal,
        };
      }

      const hariSejak = selisihHari(last.tanggal);
      const jarakSejak = last.odometer > 0 && u.odometer_terakhir >= last.odometer
        ? u.odometer_terakhir - last.odometer
        : 0;
      const rasioHari = hariSejak !== null ? hariSejak / batasHari : 0;
      const rasioKm = jarakSejak / batasKm;
      const rasio = Math.max(rasioHari, rasioKm);
      const status: StatusJadwal = rasio >= 1 ? 'lewat' : rasio >= 0.8 ? 'segera' : 'aman';

      return {
        unit: u,
        last,
        batasKm,
        batasHari,
        hariSejak,
        jarakSejak,
        persen: Math.min(100, Math.round(rasio * 100)),
        status,
      };
    }).sort((a, b) => PRIORITAS[a.status] - PRIORITAS[b.status] || b.persen - a.persen);
  }, [kendaraan.data, transaksi.data, interval]);

  const jumlahPerlu = itemJadwal.filter((i) => i.status === 'lewat' || i.status === 'segera').length;
  const jumlahAman = itemJadwal.filter((i) => i.status === 'aman').length;
  const memuat = kendaraan.isPending || transaksi.isPending;

  return (
    <section className={styles.wadah}>
      <div className={styles.kepala}>
        <div>
          <h1>Jadwal servis</h1>
          <p className="keterangan">Pantau unit yang mendekati atau melewati jadwal servis rutin.</p>
        </div>
        <Button varian="secondary" ukuran="small" onClick={() => setAturBuka((v) => !v)}>
          <Settings2 size={16} aria-hidden="true" /> {aturBuka ? 'Tutup interval' : 'Atur interval'}
        </Button>
      </div>

      {aturBuka && (
        <div className={styles.panelInterval}>
          <div className={styles.intervalGrid}>
            <Field label="Interval Motor (km)" htmlFor="int-motor-km">
              <TextInput
                id="int-motor-km"
                inputMode="numeric"
                value={interval.motorKm}
                onChange={(e) => ubahInterval('motorKm', Number(e.target.value))}
              />
            </Field>
            <Field label="Interval Motor (hari)" htmlFor="int-motor-hari">
              <TextInput
                id="int-motor-hari"
                inputMode="numeric"
                value={interval.motorHari}
                onChange={(e) => ubahInterval('motorHari', Number(e.target.value))}
              />
            </Field>
            <Field label="Interval Mobil (km)" htmlFor="int-mobil-km">
              <TextInput
                id="int-mobil-km"
                inputMode="numeric"
                value={interval.mobilKm}
                onChange={(e) => ubahInterval('mobilKm', Number(e.target.value))}
              />
            </Field>
            <Field label="Interval Mobil (hari)" htmlFor="int-mobil-hari">
              <TextInput
                id="int-mobil-hari"
                inputMode="numeric"
                value={interval.mobilHari}
                onChange={(e) => ubahInterval('mobilHari', Number(e.target.value))}
              />
            </Field>
          </div>
          <p className="keterangan">Pengaturan interval tersimpan otomatis di browser ini.</p>
        </div>
      )}

      {memuat && <SkeletonList jumlah={4} />}
      {(kendaraan.isError || transaksi.isError) && (
        <ErrorState
          pesan={kendaraan.error instanceof ApiError
            ? kendaraan.error.message
            : transaksi.error instanceof ApiError
              ? transaksi.error.message
              : 'Gagal memuat jadwal servis.'}
          padaUlang={() => { kendaraan.refetch(); transaksi.refetch(); }}
        />
      )}

      {!memuat && !kendaraan.isError && !transaksi.isError && itemJadwal.length === 0 && (
        <EmptyState
          judul="Belum ada unit aktif"
          keterangan="Tambahkan atau aktifkan unit kendaraan untuk memantau jadwal servis."
          aksi={<Button onClick={() => navigate('/unit')}>Kelola unit</Button>}
        />
      )}

      {!memuat && !kendaraan.isError && !transaksi.isError && itemJadwal.length > 0 && (
        <>
          <div className={styles.ringkasanGrid}>
            <div className={styles.kartuKpi}>
              <span className={styles.kpiLabel}>Perlu / segera servis</span>
              <strong className={`${styles.kpiNilai} ${jumlahPerlu > 0 ? styles.kpiPerhatian : ''}`}>
                {jumlahPerlu} unit
              </strong>
            </div>
            <div className={styles.kartuKpi}>
              <span className={styles.kpiLabel}>Terjadwal aman</span>
              <strong className={styles.kpiNilai}>{jumlahAman} unit</strong>
            </div>
            <div className={styles.kartuKpi}>
              <span className={styles.kpiLabel}>Total unit aktif</span>
              <strong className={styles.kpiNilai}>{itemJadwal.length} unit</strong>
            </div>
          </div>

          <div className={styles.grid}>
            {itemJadwal.map(({ unit, last, batasKm, batasHari, hariSejak, jarakSejak, persen, status }) => (
              <article key={unit.kendaraan_id} className={styles.kartu}>
                <div className={styles.kartuAtas}>
                  <div className={styles.identitas}>
                    <ChipPlat plat={unit.plat_nomor} />
                    <span className={styles.namaUnit}>{unit.nama_unit}</span>
                  </div>
                  <span className={`${styles.badge} ${styles[`badge_${status}`]}`}>
                    {status === 'lewat' && <><AlertCircle size={13} aria-hidden="true" /> Perlu servis</>}
                    {status === 'segera' && <><Clock size={13} aria-hidden="true" /> Segera servis</>}
                    {status === 'aman' && <><CheckCircle2 size={13} aria-hidden="true" /> Aman</>}
                    {status === 'belum' && <><CalendarClock size={13} aria-hidden="true" /> Belum ada riwayat</>}
                  </span>
                </div>

                <div className={styles.meta}>
                  {[unit.jenis, unit.merek, unit.model].filter(Boolean).join(' · ')} · Odometer {formatOdometer(unit.odometer_terakhir)}
                </div>

                {last ? (
                  <div className={styles.detailServis}>
                    <div className={styles.barisInfo}>
                      <span>Servis terakhir</span>
                      <strong>
                        {formatDate(last.tanggal)}
                        {hariSejak !== null ? ` (${hariSejak} hari lalu)` : ''}
                      </strong>
                    </div>
                    <div className={styles.barisInfo}>
                      <span>Pekerjaan</span>
                      <span className={styles.pekerjaan}>{last.pekerjaan || '—'}</span>
                    </div>
                    <div className={styles.barisInfo}>
                      <span>Jarak sejak servis</span>
                      <span>
                        {formatAngka(jarakSejak)} / {formatAngka(batasKm)} km · {hariSejak ?? 0} / {batasHari} hari
                      </span>
                    </div>
                    <div className={styles.rel} aria-hidden="true">
                      <div className={`${styles.batang} ${styles[`batang_${status}`]}`} style={{ width: `${persen}%` }} />
                    </div>
                  </div>
                ) : (
                  <p className={styles.kosongInfo}>
                    Belum ada catatan servis untuk unit ini. Catat servis pertama agar pengingat mulai berjalan.
                  </p>
                )}

                <div className={styles.kartuBawah}>
                  <Button
                    ukuran="small"
                    varian={status === 'lewat' || status === 'segera' ? 'primary' : 'secondary'}
                    onClick={() => navigate(`/catat?unit=${encodeURIComponent(unit.kendaraan_id)}`)}
                  >
                    <Plus size={15} aria-hidden="true" /> Catat servis
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
