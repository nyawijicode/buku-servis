import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays, ChevronDown, FileDown, Fuel, MoreHorizontal, Plus, Settings2, SlidersHorizontal,
} from 'lucide-react';
import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { ConfirmDialog } from '../../components/Dialog';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { formatAngka, formatDate, formatRupiah, periodeLabel } from '../../lib/format';
import { Draggable, gsap, reducedMotion, useGSAP } from '../../lib/motion';
import type { AuthMe, FuelConfig, FuelListResult, FuelLogDetail, UserSummary, Vehicle } from '../../lib/types';
import { FuelConfigSheet } from './FuelConfigSheet';
import { FuelDetailSheet } from './FuelDetailSheet';
import {
  bacaFuelFilter, fuelFilterAktif, FuelFilterSheet, tulisFuelFilter, type FuelUrlFilters,
} from './FuelFilterSheet';
import { FuelPdfDialog } from './FuelPdfDialog';
import { formatRasioBbm } from './fuelRatio';
import styles from './FuelPage.module.css';

const HALAMAN = 25;

export function FuelPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { id: detailId } = useParams();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const daftarRef = useRef<HTMLDivElement>(null);
  const [panelFilter, setPanelFilter] = useState(false);
  const [panelPdf, setPanelPdf] = useState(false);
  const [panelConfig, setPanelConfig] = useState(false);
  const [menuBaris, setMenuBaris] = useState('');
  const [batalkanId, setBatalkanId] = useState('');

  const f = bacaFuelFilter(params);
  const baru = params.get('baru') === '1';

  const kendaraan = useQuery({ queryKey: ['vehicles'], queryFn: () => rpc<Vehicle[]>('vehicles.list') });
  const bbmConfig = useQuery({ queryKey: ['fuel', 'config'], queryFn: () => rpc<FuelConfig[]>('fuel.configList') });
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const isAdmin = me.data?.user.role === 'admin';
  const daftarUsers = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => rpc<UserSummary[]>('users.list'),
    enabled: isAdmin,
  });

  const daftar = useQuery({
    queryKey: ['fuel', 'list', f.unit, f.dari, f.sampai, f.jenis, f.jenisBbm, f.user, f.page],
    queryFn: () => rpc<FuelListResult>('fuel.list', {
      kendaraan_ids: f.unit,
      dari: f.dari,
      sampai: f.sampai,
      jenis: f.jenis,
      jenis_bbm: f.jenisBbm,
      created_by: f.user || undefined,
      page: f.page,
      pageSize: HALAMAN,
    }),
  });

  const ubahFilter = (perubahan: Partial<FuelUrlFilters>) => {
    const next: FuelUrlFilters = { ...f, ...perubahan, page: perubahan.page ?? 1 };
    setParams(tulisFuelFilter(next));
  };

  const hapusFilter = () => {
    ubahFilter({ unit: [], dari: '', sampai: '', jenis: '', jenisBbm: '', user: '', page: 1 });
  };

  useEffect(() => {
    if (!menuBaris) return;
    const tutup = () => setMenuBaris('');
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuBaris(''); };
    window.addEventListener('click', tutup);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('click', tutup);
      window.removeEventListener('keydown', esc);
    };
  }, [menuBaris]);

  useEffect(() => {
    if (baru) {
      const next = new URLSearchParams(params);
      next.delete('baru');
      setParams(next, { replace: true });
    }
  }, [baru, params, setParams]);

  useGSAP(() => {
    if (!daftarRef.current) return;
    const mm = gsap.matchMedia();
    mm.add('(max-width: 1023px)', () => {
      if (reducedMotion()) return;
      const draggables = Array.from(daftarRef.current!.querySelectorAll<HTMLElement>('[data-geser]'))
        .map((baris) => Draggable.create(baris, {
          type: 'x',
          bounds: { minX: -160, maxX: 0 },
          edgeResistance: 0.9,
          allowNativeTouchScrolling: true,
          zIndexBoost: false,
          onDragStart() { baris.dataset.dragged = '1'; },
          onRelease() {
            const buka = this.x < -60;
            gsap.to(baris, {
              x: buka ? -152 : 0,
              duration: 0.2,
              onComplete: () => { delete baris.dataset.dragged; },
            });
          },
        })[0]);
      return () => draggables.forEach((d) => d.kill());
    });
    return () => mm.revert();
  }, { scope: daftarRef, dependencies: [daftar.dataUpdatedAt] });

  const batalkan = useMutation({
    mutationFn: () => rpc<FuelLogDetail>('fuel.cancel', { bbm_log_id: batalkanId }),
    onSuccess: async () => {
      setBatalkanId('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['fuel'] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      ]);
      tampil('Riwayat BBM dibatalkan.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Pembatalan gagal.', 'error'),
  });

  const adaFilter = fuelFilterAktif(f);
  const totalHalaman = Math.max(1, Math.ceil((daftar.data?.total || 0) / HALAMAN));
  const summary = daftar.data?.summary;

  return (
    <div className={styles.wadah}>
      <div className={styles.kepala}>
        <h1>Riwayat BBM</h1>
        <div className={styles.kepalaAksi}>
          <Button varian="secondary" onClick={() => setPanelConfig(true)}>
            <Settings2 size={17} aria-hidden="true" /> Harga BBM
          </Button>
          <Button varian="secondary" onClick={() => setPanelPdf(true)} disabled={adaFilter && !daftar.isSuccess}>
            <FileDown size={17} aria-hidden="true" /> Cetak PDF
          </Button>
          <Button onClick={() => navigate('/bbm/catat')}>
            <Plus size={18} aria-hidden="true" /> Catat BBM
          </Button>
        </div>
      </div>

      <div className={styles.filterBar}>
        <button
          type="button"
          className={`${styles.pemicu} ${f.unit.length ? styles.pemicuAktif : ''}`}
          onClick={() => setPanelFilter(true)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          Unit{f.unit.length ? ` (${f.unit.length})` : ''} <ChevronDown size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`${styles.pemicu} ${f.dari || f.sampai ? styles.pemicuAktif : ''}`}
          onClick={() => setPanelFilter(true)}
        >
          <CalendarDays size={16} aria-hidden="true" />
          {periodeLabel(f.dari, f.sampai)} <ChevronDown size={15} aria-hidden="true" />
        </button>
        {(f.jenis || f.jenisBbm || f.user) && (
          <button type="button" className={`${styles.pemicu} ${styles.pemicuAktif}`} onClick={() => setPanelFilter(true)}>
            {[
              f.jenis,
              f.jenisBbm,
              (daftarUsers.data || []).find((u) => u.user_id === f.user)?.nama,
            ].filter(Boolean).join(' · ')}
          </button>
        )}
        {adaFilter && (
          <Button varian="ghost" ukuran="small" onClick={hapusFilter}>Hapus filter</Button>
        )}
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kartuKpi}>
          <span className={styles.kpiLabel}>Total biaya BBM</span>
          <strong className={styles.kpiNilai}>{formatRupiah(summary?.total_nominal || 0)}</strong>
          <span className="keterangan">{summary?.jumlah_pengisian ?? 0} pengisian</span>
        </div>
        <div className={styles.kartuKpi}>
          <span className={styles.kpiLabel}>Total volume</span>
          <strong className={styles.kpiNilai}>
            {(summary?.total_liter || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} L
          </strong>
          <span className="keterangan">{formatAngka(summary?.total_jarak || 0)} km ditempuh</span>
        </div>
        <div className={styles.kartuKpi}>
          <span className={styles.kpiLabel}>Rata-rata perbandingan</span>
          <strong className={`${styles.kpiNilai} ${styles.kpiPrimary}`}>
            <Fuel size={18} aria-hidden="true" />
            {summary?.rata_rata_km_per_liter
              ? `${formatRasioBbm(summary.rata_rata_km_per_liter).rasioTeks} (${formatRasioBbm(summary.rata_rata_km_per_liter).kmPerLiterTeks})`
              : '—'}
          </strong>
          <span className="keterangan">
            {summary?.rata_rata_km_per_liter
              ? `${formatRasioBbm(summary.rata_rata_km_per_liter).penjelasan} · ${periodeLabel(f.dari, f.sampai)}`
              : periodeLabel(f.dari, f.sampai)}
          </span>
        </div>
      </div>

      {daftar.isPending && <SkeletonList jumlah={5} />}
      {daftar.isError && (
        <ErrorState
          pesan={daftar.error instanceof ApiError ? daftar.error.message : 'Gagal memuat riwayat BBM.'}
          padaUlang={() => daftar.refetch()}
        />
      )}
      {daftar.isSuccess && daftar.data.items.length === 0 && (
        adaFilter
          ? <EmptyState judul="Tidak ada catatan BBM pada filter ini." aksi={<Button varian="secondary" onClick={hapusFilter}>Hapus filter</Button>} />
          : <EmptyState
              judul="Belum ada catatan pengisian BBM."
              keterangan="Catat pengisian bensin untuk memantau liter dan konsumsi km/liter."
              aksi={<Button onClick={() => navigate('/bbm/catat')}>Catat BBM</Button>}
            />
      )}

      {daftar.isSuccess && daftar.data.items.length > 0 && (
        <div className={styles.tabel} ref={daftarRef}>
          <div className={styles.headerTabel} aria-hidden="true">
            <span>Tanggal</span><span>Plat</span><span>BBM &amp; Odometer</span><span>Volume</span>
            <span>Perbandingan</span><span style={{ textAlign: 'right' }}>Nominal</span><span />
          </div>
          {daftar.data.items.map((l, idx) => {
            const rasio = formatRasioBbm(l.konsumsi_km_per_liter, l.jenis, l.jenis_bbm);
            const rowKey = l.bbm_log_id || `row-${idx}`;
            return (
            <div className={styles.barisWadah} key={rowKey}>
              <div className={styles.geserWrap}>
                <div className={styles.aksiGeser} aria-hidden="true">
                  <button type="button" onClick={() => navigate(`/bbm/catat/${l.bbm_log_id}`)}>Ubah</button>
                  {me.data?.user.role === 'admin' && (
                    <button type="button" className={styles.batalkan} onClick={() => setBatalkanId(l.bbm_log_id)}>
                      Batalkan
                    </button>
                  )}
                </div>
                <div
                  className={styles.baris}
                  data-geser
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if ((e.currentTarget as HTMLElement).dataset.dragged === '1') return;
                    navigate(`/bbm/${l.bbm_log_id}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/bbm/${l.bbm_log_id}`);
                    }
                  }}
                >
                  <div className={styles.barisAtas}>
                    <span className={styles.tanggal}>{formatDate(l.tanggal)}</span>
                    <ChipPlat plat={l.plat_nomor} />
                    <span className={styles.total}>{formatRupiah(l.nominal)}</span>
                  </div>
                  <div className={styles.barisBawah}>
                    <span className={styles.infoUtama}>
                      {l.jenis_bbm} · {formatAngka(l.odometer_sebelum)} → {formatAngka(l.odometer_baru)} km (+{formatAngka(l.jarak)} km)
                    </span>
                    <span className={styles.infoSub}>
                      {l.liter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L · {l.nama_unit}{l.spbu ? ` · ${l.spbu}` : ''}
                    </span>
                  </div>
                  <span className={styles.volume}>
                    {l.liter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L
                  </span>
                  <span
                    className={`${styles.rasioBadge} ${rasio.status ? styles[`rasio_${rasio.status}`] : ''}`}
                    title={`${rasio.penjelasan} (${rasio.kmPerLiterTeks})`}
                  >
                    {rasio.rasioTeks}{rasio.labelStatus ? ` · ${rasio.labelStatus}` : ''}
                  </span>
                  <button
                    type="button"
                    className={styles.menuTombol}
                    aria-label={`Aksi catatan ${rowKey}`}
                    aria-expanded={menuBaris === rowKey}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuBaris((s) => s === rowKey ? '' : rowKey);
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>
              </div>
              {menuBaris === rowKey && (
                <div className={styles.menuBaris} role="menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuBaris('');
                      if (!l.bbm_log_id) {
                        tampil('ID catatan BBM kosong. Periksa kolom bbm_log_id di sheet riwayat_bbm.', 'error');
                        return;
                      }
                      navigate(`/bbm/${l.bbm_log_id}`);
                    }}
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuBaris('');
                      navigate(l.bbm_log_id ? `/bbm/catat/${l.bbm_log_id}` : '/bbm/catat');
                    }}
                  >
                    Ubah
                  </button>
                  {me.data?.user.role === 'admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      className={`${styles.menuItem} ${styles.menuItemDanger}`}
                      onClick={() => {
                        setMenuBaris('');
                        if (!l.bbm_log_id) {
                          tampil('ID catatan BBM kosong. Periksa kolom bbm_log_id di sheet riwayat_bbm.', 'error');
                          return;
                        }
                        setBatalkanId(l.bbm_log_id);
                      }}
                    >
                      Batalkan
                    </button>
                  )}
                </div>
              )}
            </div>
            );
          })}
          <div className={styles.halaman}>
            <span>Halaman {f.page} dari {totalHalaman} · {daftar.data.total} pengisian</span>
            <div className={styles.halamanAksi}>
              <Button varian="secondary" ukuran="small" disabled={f.page <= 1}
                onClick={() => ubahFilter({ page: f.page - 1 })}>Sebelumnya</Button>
              <Button varian="secondary" ukuran="small" disabled={f.page >= totalHalaman}
                onClick={() => ubahFilter({ page: f.page + 1 })}>Berikutnya</Button>
            </div>
          </div>
        </div>
      )}

      <FuelFilterSheet
        buka={panelFilter}
        filter={f}
        kendaraan={kendaraan.data || []}
        konfigurasiBbm={bbmConfig.data || []}
        users={isAdmin ? (daftarUsers.data || []) : undefined}
        padaUbah={ubahFilter}
        padaHapus={hapusFilter}
        padaTutup={() => setPanelFilter(false)}
      />

      <FuelPdfDialog
        buka={panelPdf}
        filter={f}
        kendaraan={kendaraan.data || []}
        appName={me.data?.appName || 'Buku Servis'}
        padaTutup={() => setPanelPdf(false)}
      />

      <FuelConfigSheet
        buka={panelConfig}
        padaTutup={() => setPanelConfig(false)}
      />

      <FuelDetailSheet
        bbmLogId={detailId || ''}
        padaTutup={() => navigate('/bbm', { replace: true })}
      />

      <ConfirmDialog
        buka={Boolean(batalkanId)}
        judul="Batalkan riwayat BBM"
        pesan="Catatan BBM dibatalkan dan tidak dihitung lagi di laporan. Lanjutkan?"
        labelKonfirmasi="Batalkan"
        varian="danger"
        memuat={batalkan.isPending}
        saatKonfirmasi={() => batalkan.mutate()}
        saatTutup={() => setBatalkanId('')}
      />
    </div>
  );
}
