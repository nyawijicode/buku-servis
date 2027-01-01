import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, FileDown, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { ApiError, rpc } from '../../lib/api';
import { bacaFilter, filterAktif, keFilterParams, tulisFilter, type UrlFilters } from '../../lib/filters';
import { formatRupiah, periodeLabel } from '../../lib/format';
import { gsap, reducedMotion, useGSAP } from '../../lib/motion';
import type { AuthMe, Category, ReportSummary, UserSummary, Vehicle } from '../../lib/types';
import { FilterSheet } from '../transactions/FilterSheet';
import { CetakPdfDialog } from './CetakPdf';
import styles from './ReportsPage.module.css';

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [panelFilter, setPanelFilter] = useState(false);
  const [panelPdf, setPanelPdf] = useState(false);
  const wadahRef = useRef<HTMLDivElement>(null);
  const f = bacaFilter(params);

  const kendaraan = useQuery({ queryKey: ['vehicles'], queryFn: () => rpc<Vehicle[]>('vehicles.list') });
  const kategori = useQuery({ queryKey: ['categories'], queryFn: () => rpc<Category[]>('categories.list') });
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const isAdmin = me.data?.user.role === 'admin';
  const daftarUsers = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => rpc<UserSummary[]>('users.list'),
    enabled: isAdmin,
  });
  const ringkasan = useQuery({
    queryKey: ['reports', 'summary', f.unit, f.dari, f.sampai, f.jenis, f.kategori, f.user],
    queryFn: () => rpc<ReportSummary>('reports.summary', keFilterParams(f)),
  });

  useGSAP(() => {
    if (!wadahRef.current) return;
    const batang = wadahRef.current.querySelectorAll<HTMLElement>('[data-batang]');
    batang.forEach((el) => {
      const target = Number(el.dataset.nilai) || 0;
      if (reducedMotion()) gsap.set(el, { scaleX: target });
      else gsap.fromTo(el, { scaleX: 0 }, { scaleX: target, duration: 0.4, ease: 'power2.out' });
    });
  }, { scope: wadahRef, dependencies: [ringkasan.dataUpdatedAt] });

  const ubahFilter = (perubahan: Partial<UrlFilters>) => {
    setParams(tulisFilter({ ...f, ...perubahan, page: 1 }));
  };
  const hapusFilter = () => {
    setParams(tulisFilter({ unit: [], dari: '', sampai: '', jenis: '', kategori: '', user: '', page: 1 }));
  };

  const adaFilter = filterAktif(f);
  const data = ringkasan.data;
  const maksUnit = Math.max(1, ...(data?.per_unit.map((u) => u.total) || [1]));
  const maksKategori = Math.max(1, ...(data?.per_kategori.map((k) => k.total) || [1]));

  return (
    <div className={styles.wadah} ref={wadahRef}>
      <div className={styles.kepala}>
        <h1>Laporan</h1>
        <Button varian="secondary" onClick={() => setPanelPdf(true)}>
          <FileDown size={17} aria-hidden="true" /> Cetak PDF
        </Button>
      </div>

      <div className={styles.filterBar}>
        <button type="button" className={`${styles.pemicu} ${f.unit.length ? styles.pemicuAktif : ''}`}
          onClick={() => setPanelFilter(true)}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          Unit{f.unit.length ? ` (${f.unit.length})` : ''} <ChevronDown size={15} aria-hidden="true" />
        </button>
        <button type="button" className={`${styles.pemicu} ${f.dari || f.sampai ? styles.pemicuAktif : ''}`}
          onClick={() => setPanelFilter(true)}>
          <CalendarDays size={16} aria-hidden="true" />
          {periodeLabel(f.dari, f.sampai)} <ChevronDown size={15} aria-hidden="true" />
        </button>
        {f.user && (
          <button type="button" className={`${styles.pemicu} ${styles.pemicuAktif}`}
            onClick={() => setPanelFilter(true)}>
            {(daftarUsers.data || []).find((u) => u.user_id === f.user)?.nama || 'User'}
          </button>
        )}
        {adaFilter && <Button varian="ghost" ukuran="small" onClick={hapusFilter}>Hapus filter</Button>}
      </div>

      {ringkasan.isPending && <SkeletonList jumlah={5} />}
      {ringkasan.isError && (
        <ErrorState
          pesan={ringkasan.error instanceof ApiError ? ringkasan.error.message : 'Gagal memuat laporan.'}
          padaUlang={() => ringkasan.refetch()}
        />
      )}
      {ringkasan.isSuccess && data && (
        <>
          <div className={styles.ringkasan}>
            <div>
              <div className={styles.totalBiaya}>{formatRupiah(data.total_biaya)}</div>
              <span className="keterangan">
                {data.jumlah_kunjungan} kunjungan · {periodeLabel(data.periode.dari, data.periode.sampai)}
              </span>
            </div>
          </div>

          {data.jumlah_kunjungan === 0 && (
            <EmptyState
              judul={adaFilter ? 'Tidak ada transaksi pada filter ini.' : 'Belum ada catatan servis.'}
              aksi={adaFilter
                ? <Button varian="secondary" onClick={hapusFilter}>Hapus filter</Button>
                : <Button onClick={() => navigate('/catat')}>Catat servis</Button>}
            />
          )}

          {data.jumlah_kunjungan > 0 && (
            <div className={styles.grid}>
              <section className={styles.panel}>
                <h2 className={styles.judul}>Biaya per unit</h2>
                {data.per_unit.map((u) => (
                  <div className={styles.baris} key={u.kendaraan_id}>
                    <div className={styles.atas}>
                      <ChipPlat plat={u.plat_nomor} />
                      <span className={styles.nama}>{u.nama_unit}</span>
                      <span className={styles.nilai}>{formatRupiah(u.total)}</span>
                    </div>
                    <span className={styles.meta}>{u.kunjungan} kunjungan · {u.jenis}</span>
                    <div className={styles.rel}>
                      <div className={styles.batang} data-batang
                        data-nilai={Math.max(0.02, u.total / maksUnit)}
                        style={{ transform: `scaleX(${Math.max(0.02, u.total / maksUnit)})` }} />
                    </div>
                  </div>
                ))}
              </section>

              <section className={styles.panel}>
                <h2 className={styles.judul}>Biaya per kategori</h2>
                {data.per_kategori.length === 0 && (
                  <div className={styles.baris}><span className={styles.meta}>Belum ada item perawatan.</span></div>
                )}
                {data.per_kategori.map((k) => (
                  <div className={styles.baris} key={k.kategori_id}>
                    <div className={styles.atas}>
                      <span className={styles.nama}>{k.nama}</span>
                      <span className={styles.nilai}>{formatRupiah(k.total)}</span>
                    </div>
                    <span className={styles.meta}>{k.qty} item</span>
                    <div className={styles.rel}>
                      <div className={styles.batang} data-batang
                        data-nilai={Math.max(0.02, k.total / maksKategori)}
                        style={{ transform: `scaleX(${Math.max(0.02, k.total / maksKategori)})` }} />
                    </div>
                  </div>
                ))}
                <p className={styles.keterangan}>
                  {data.keterangan_kategori}
                </p>
              </section>
            </div>
          )}
        </>
      )}

      <FilterSheet
        buka={panelFilter}
        filter={f}
        kendaraan={kendaraan.data || []}
        kategori={kategori.data || []}
        users={isAdmin ? (daftarUsers.data || []) : undefined}
        padaUbah={ubahFilter}
        padaHapus={hapusFilter}
        padaTutup={() => setPanelFilter(false)}
      />

      <CetakPdfDialog
        buka={panelPdf}
        filter={f}
        kendaraan={kendaraan.data || []}
        appName={me.data?.appName || 'Buku Servis'}
        padaTutup={() => setPanelPdf(false)}
      />
    </div>
  );
}
