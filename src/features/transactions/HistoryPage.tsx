import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, FileDown, MoreHorizontal, Plus, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { ConfirmDialog } from '../../components/Dialog';
import { EmptyState, ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { bacaFilter, filterAktif, keFilterParams, tulisFilter, type UrlFilters } from '../../lib/filters';
import { formatDate, formatRupiah, periodeLabel } from '../../lib/format';
import { Draggable, Flip, gsap, reducedMotion, useGSAP } from '../../lib/motion';
import type {
  AuthMe, Category, ReportSummary, TransactionDetail, TransactionListResult, UserSummary, Vehicle,
} from '../../lib/types';
import { CetakPdfDialog } from '../reports/CetakPdf';
import { FilterSheet } from './FilterSheet';
import { TransactionDetailSheet } from './TransactionDetailSheet';
import styles from './HistoryPage.module.css';

const HALAMAN = 25;

export function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { id: detailId } = useParams();
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const daftarRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const totalSebelumnya = useRef(0);
  const [totalTampil, setTotalTampil] = useState(0);
  const [panelFilter, setPanelFilter] = useState(false);
  const [menuBaris, setMenuBaris] = useState('');
  const [panelPdf, setPanelPdf] = useState(false);
  const [batalkanId, setBatalkanId] = useState('');

  const f = bacaFilter(params);
  const filterApi = keFilterParams(f);
  const baru = params.get('baru') === '1';

  const kendaraan = useQuery({ queryKey: ['vehicles'], queryFn: () => rpc<Vehicle[]>('vehicles.list') });
  const kategori = useQuery({ queryKey: ['categories'], queryFn: () => rpc<Category[]>('categories.list') });
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const isAdmin = me.data?.user.role === 'admin';
  const daftarUsers = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => rpc<UserSummary[]>('users.list'),
    enabled: isAdmin,
  });

  const daftar = useQuery({
    queryKey: ['transactions', 'list', f.unit, f.dari, f.sampai, f.jenis, f.kategori, f.user, f.page],
    queryFn: () => rpc<TransactionListResult>('transactions.list', {
      ...filterApi,
      page: f.page,
      pageSize: HALAMAN,
    }),
  });

  const ringkasan = useQuery({
    queryKey: ['reports', 'summary', f.unit, f.dari, f.sampai, f.jenis, f.kategori, f.user],
    queryFn: () => rpc<ReportSummary>('reports.summary', filterApi),
  });

  const ubahFilter = (perubahan: Partial<UrlFilters>) => {
    if (daftarRef.current && !reducedMotion()) {
      flipState.current = Flip.getState(daftarRef.current.querySelectorAll('[data-trx]'));
    }
    const next: UrlFilters = { ...f, ...perubahan, page: perubahan.page ?? 1 };
    setParams(tulisFilter(next));
  };

  const hapusFilter = () => {
    ubahFilter({ unit: [], dari: '', sampai: '', jenis: '', kategori: '', user: '', page: 1 });
  };

  // Flip saat filter berubah; sorot baris baru setelah simpan.
  useGSAP(() => {
    if (!daftarRef.current) return;
    if (flipState.current && !reducedMotion()) {
      Flip.from(flipState.current, {
        duration: 0.3,
        ease: 'power2.out',
        absolute: true,
        onEnter: (el) => gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.3 }),
        onLeave: (el) => gsap.to(el, { opacity: 0, duration: 0.2 }),
      });
      flipState.current = null;
    }
    if (baru && !reducedMotion()) {
      const barisBaru = daftarRef.current.querySelector('[data-trx]');
      if (barisBaru) {
        gsap.fromTo(barisBaru, { backgroundColor: '#FFF9E6' }, {
          backgroundColor: '#FFFFFF',
          duration: 1.2,
          ease: 'power1.out',
          clearProps: 'backgroundColor',
        });
      }
    }
  }, { scope: daftarRef, dependencies: [daftar.dataUpdatedAt] });

  // Angka total bergulir dari nilai lama ke baru.
  useGSAP(() => {
    const target = ringkasan.data?.total_biaya || 0;
    const awal = totalSebelumnya.current;
    totalSebelumnya.current = target;
    if (awal === target) { setTotalTampil(target); return; }
    if (reducedMotion()) { setTotalTampil(target); return; }
    const obj = { nilai: awal };
    gsap.to(obj, {
      nilai: target,
      duration: 0.4,
      ease: 'power2.out',
      onUpdate: () => setTotalTampil(Math.round(obj.nilai)),
      onComplete: () => setTotalTampil(target),
    });
  }, { dependencies: [ringkasan.dataUpdatedAt] });

  // Geser baris ke kiri di HP untuk membuka Edit / Batalkan.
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

  const batalkan = useMutation({
    mutationFn: () => rpc<TransactionDetail>('transactions.cancel', { transaksi_id: batalkanId }),
    onSuccess: async () => {
      setBatalkanId('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['reports'] }),
      ]);
      tampil('Transaksi dibatalkan.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Pembatalan gagal.', 'error'),
  });

  const adaFilter = filterAktif(f);
  const totalHalaman = Math.max(1, Math.ceil((daftar.data?.total || 0) / HALAMAN));
  const daftarUnit = kendaraan.data || [];

  return (
    <div className={styles.wadah}>
      <div className={styles.kepala}>
        <h1>Riwayat servis</h1>
        <div className={styles.kepalaAksi}>
          <Button varian="secondary" onClick={() => setPanelPdf(true)} disabled={adaFilter && !daftar.isSuccess}>
            <FileDown size={17} aria-hidden="true" /> Cetak PDF
          </Button>
          <Button onClick={() => navigate('/catat')}>
            <Plus size={18} aria-hidden="true" /> Catat servis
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
        {(f.jenis || f.kategori || f.user) && (
          <button type="button" className={`${styles.pemicu} ${styles.pemicuAktif}`} onClick={() => setPanelFilter(true)}>
            {[
              f.jenis,
              (kategori.data || []).find((k) => k.kategori_id === f.kategori)?.nama,
              (daftarUsers.data || []).find((u) => u.user_id === f.user)?.nama,
            ].filter(Boolean).join(' · ')}
          </button>
        )}
        {adaFilter && (
          <Button varian="ghost" ukuran="small" onClick={hapusFilter}>Hapus filter</Button>
        )}
      </div>

      <div className={styles.ringkasan}>
        <div>
          <div className={styles.totalBiaya}>{formatRupiah(totalTampil)}</div>
          <span className="keterangan">
            dari {ringkasan.data?.jumlah_kunjungan ?? daftar.data?.total ?? 0} kunjungan · {periodeLabel(f.dari, f.sampai)}
          </span>
        </div>
        {(ringkasan.isPending || daftar.isPending) && <div className="skeleton" style={{ width: 120, height: 20 }} />}
      </div>

      {daftar.isPending && <SkeletonList jumlah={6} />}
      {daftar.isError && (
        <ErrorState
          pesan={daftar.error instanceof ApiError ? daftar.error.message : 'Gagal memuat riwayat.'}
          padaUlang={() => daftar.refetch()}
        />
      )}
      {daftar.isSuccess && daftar.data.items.length === 0 && (
        adaFilter
          ? <EmptyState judul="Tidak ada transaksi pada filter ini." aksi={<Button varian="secondary" onClick={hapusFilter}>Hapus filter</Button>} />
          : <EmptyState
              judul="Belum ada catatan servis."
              aksi={<Button onClick={() => navigate('/catat')}>Catat servis</Button>}
            />
      )}

      {daftar.isSuccess && daftar.data.items.length > 0 && (
        <div className={styles.tabel} ref={daftarRef}>
          <div className={styles.headerTabel} aria-hidden="true">
            <span>Tanggal</span><span>Plat</span><span>Catatan</span><span>Bengkel</span>
            <span style={{ textAlign: 'right' }}>Total</span><span />
          </div>
          {daftar.data.items.map((t) => (
            <div className={styles.barisWadah} key={t.transaksi_id} data-trx={t.transaksi_id}>
              <div className={styles.geserWrap}>
                <div className={styles.aksiGeser} aria-hidden="true">
                  <button type="button" onClick={() => navigate(`/catat/manual/${t.transaksi_id}`)}>Ubah</button>
                  {me.data?.user.role === 'admin' && (
                    <button type="button" className={styles.batalkan} onClick={() => setBatalkanId(t.transaksi_id)}>
                      Batalkan
                    </button>
                  )}
                </div>
                <div
                  className={styles.baris}
                  data-geser
                  role="button"
                  tabIndex={0}
                  aria-label={`Lihat detail ${formatDate(t.tanggal)} ${t.plat_nomor} ${formatRupiah(t.total)}`}
                  onClick={(e) => {
                    if ((e.currentTarget as HTMLElement).dataset.dragged === '1') return;
                    navigate(`/riwayat/${t.transaksi_id}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/riwayat/${t.transaksi_id}`);
                    }
                  }}
                >
                  <div className={styles.barisAtas}>
                    <span className={styles.tanggal}>{formatDate(t.tanggal)}</span>
                    <ChipPlat plat={t.plat_nomor} />
                    <span className={styles.total}>{formatRupiah(t.total)}</span>
                  </div>
                  <div className={styles.barisBawah}>
                    <span className={styles.pekerjaan}>{t.catatan || t.pekerjaan || '—'}</span>
                    <span className={styles.bengkel}>{t.bengkel || t.nama_unit}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.menuTombol}
                    aria-label={`Aksi transaksi ${t.transaksi_id}`}
                    aria-expanded={menuBaris === t.transaksi_id}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuBaris((s) => s === t.transaksi_id ? '' : t.transaksi_id);
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>
              </div>
              {menuBaris === t.transaksi_id && (
                <div className={styles.menuBaris} role="menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => { setMenuBaris(''); navigate(`/riwayat/${t.transaksi_id}`); }}
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => { setMenuBaris(''); navigate(`/catat/manual/${t.transaksi_id}`); }}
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
                        setBatalkanId(t.transaksi_id);
                      }}
                    >
                      Batalkan
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          <div className={styles.halaman}>
            <span>Halaman {f.page} dari {totalHalaman} · {daftar.data.total} transaksi</span>
            <div className={styles.halamanAksi}>
              <Button varian="secondary" ukuran="small" disabled={f.page <= 1}
                onClick={() => ubahFilter({ page: f.page - 1 })}>Sebelumnya</Button>
              <Button varian="secondary" ukuran="small" disabled={f.page >= totalHalaman}
                onClick={() => ubahFilter({ page: f.page + 1 })}>Berikutnya</Button>
            </div>
          </div>
        </div>
      )}

      <FilterSheet
        buka={panelFilter}
        filter={f}
        kendaraan={daftarUnit}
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

      <TransactionDetailSheet
        transaksiId={detailId || ''}
        padaTutup={() => navigate('/servis', { replace: true })}
      />

      <ConfirmDialog
        buka={Boolean(batalkanId)}
        judul="Batalkan transaksi"
        pesan="Transaksi dibatalkan dan tidak dihitung lagi di laporan. Lanjutkan?"
        labelKonfirmasi="Batalkan transaksi"
        varian="danger"
        memuat={batalkan.isPending}
        saatKonfirmasi={() => batalkan.mutate()}
        saatTutup={() => setBatalkanId('')}
      />
    </div>
  );
}
