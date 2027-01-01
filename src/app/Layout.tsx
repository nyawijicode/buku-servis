import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ClipboardList, CarFront, BarChart3, FolderTree, Plus,
  LogOut, Menu, PanelLeftClose, PanelLeftOpen, UserCircle2, CalendarClock, Fuel, Users,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { ApiError, rpc } from '../lib/api';
import { setPageMeta } from '../lib/seo';
import type { AuthMe } from '../lib/types';
import styles from './Layout.module.css';

const NAV_UTAMA = [
  { ke: '/servis', label: 'Servis', ikon: ClipboardList, akhir: false },
  { ke: '/bbm', label: 'BBM', ikon: Fuel, akhir: false },
  { ke: '/unit', label: 'Unit', ikon: CarFront, akhir: false },
  { ke: '/jadwal', label: 'Jadwal', ikon: CalendarClock, akhir: false },
  { ke: '/laporan', label: 'Laporan', ikon: BarChart3, akhir: false },
];

const KUNCI_SIDEBAR = 'buku_servis_sidebar_tersembunyi';

function judulHalaman(pathname: string): string {
  if (pathname.startsWith('/servis') || pathname.startsWith('/riwayat')) return 'Riwayat servis';
  if (pathname.startsWith('/bbm/catat')) return 'Catat pengisian BBM';
  if (pathname.startsWith('/bbm')) return 'Riwayat BBM';
  if (pathname.startsWith('/unit')) return 'Unit kendaraan';
  if (pathname.startsWith('/jadwal')) return 'Jadwal servis';
  if (pathname.startsWith('/laporan')) return 'Laporan';
  if (pathname.startsWith('/kategori')) return 'Kategori perawatan';
  if (pathname.startsWith('/pengguna')) return 'Kelola user';
  if (pathname.startsWith('/periksa')) return 'Periksa nota';
  if (pathname.startsWith('/catat')) return 'Catat servis';
  return 'Buku Servis';
}

function bacaSidebarTersembunyi(): boolean {
  try {
    return localStorage.getItem(KUNCI_SIDEBAR) === '1';
  } catch {
    return false;
  }
}

export function Layout() {
  const [tersembunyi, setTersembunyi] = useState(bacaSidebarTersembunyi);
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const lokasi = useLocation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const appName = me.data?.appName || 'Buku Servis';
  const halamanAktif = judulHalaman(lokasi.pathname);

  useEffect(() => {
    setMenuTerbuka(false);
    setPageMeta({
      title: `${halamanAktif} — ${appName}`,
      robots: 'noindex, nofollow',
    });
  }, [lokasi.pathname, halamanAktif, appName]);

  const ubahSidebar = () => {
    setTersembunyi((lama) => {
      const baru = !lama;
      try {
        localStorage.setItem(KUNCI_SIDEBAR, baru ? '1' : '0');
      } catch {
        // Abaikan bila localStorage tidak tersedia.
      }
      return baru;
    });
  };

  const keluar = useMutation({
    mutationFn: () => rpc('auth.logout'),
    onSettled: async () => {
      await queryClient.clear();
      navigate('/login', { replace: true });
    },
  });

  const daftarNavigasi = (
    <>
      {NAV_UTAMA.map((item) => (
        <NavLink
          key={item.ke}
          to={item.ke}
          end={item.akhir}
          className={({ isActive }) => `${styles.sidebarLink} ${isActive ? styles.sidebarAktif : ''}`}
        >
          <item.ikon size={18} aria-hidden="true" />
          <span>{item.label}</span>
        </NavLink>
      ))}
      {me.data?.user.role === 'admin' && (
        <>
          <NavLink
            to="/kategori"
            className={({ isActive }) => `${styles.sidebarLink} ${isActive ? styles.sidebarAktif : ''}`}
          >
            <FolderTree size={18} aria-hidden="true" />
            <span>Kategori</span>
          </NavLink>
          <NavLink
            to="/pengguna"
            className={({ isActive }) => `${styles.sidebarLink} ${isActive ? styles.sidebarAktif : ''}`}
          >
            <Users size={18} aria-hidden="true" />
            <span>Kelola user</span>
          </NavLink>
        </>
      )}
    </>
  );

  return (
    <div className={`${styles.app} ${tersembunyi ? styles.appTertutup : ''}`}>
      <aside
        className={`${styles.sidebar} ${tersembunyi ? styles.sidebarTertutup : ''}`}
        aria-label="Navigasi utama"
        aria-hidden={tersembunyi}
      >
        <div className={styles.brandBaris}>
          <span className={styles.tanda} aria-hidden="true">BS</span>
          <span className={styles.brand}>{appName}</span>
          <button
            type="button"
            className={styles.tombolLipat}
            onClick={ubahSidebar}
            aria-label="Sembunyikan sidebar"
            title="Sembunyikan sidebar"
          >
            <PanelLeftClose size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.sidebarIsi}>
          <Button penuh onClick={() => navigate('/catat')}>
            <Plus size={18} aria-hidden="true" />
            <span>Catat servis</span>
          </Button>
          <nav className={styles.sidebarNav}>
            {daftarNavigasi}
          </nav>
        </div>

        <div className={styles.sidebarFooter}>
          <div className={styles.pengguna}>
            <UserCircle2 size={18} aria-hidden="true" />
            <div className={styles.penggunaInfo}>
              <span className={styles.penggunaNama}>{me.data?.user.nama || me.data?.user.username}</span>
              <span className={styles.penggunaPeran}>{me.data?.user.role}</span>
            </div>
          </div>
          <Button
            varian="secondary"
            ukuran="small"
            penuh
            onClick={() => keluar.mutate()}
            disabled={keluar.isPending}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Keluar</span>
          </Button>
        </div>
      </aside>

      <div className={styles.kanan}>
        <header className={styles.header}>
          <button
            type="button"
            className={styles.tombolMenu}
            onClick={() => setMenuTerbuka(true)}
            aria-label="Buka menu navigasi"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.tombolSidebarDesktop}
            onClick={ubahSidebar}
            aria-label={tersembunyi ? 'Tampilkan sidebar' : 'Sembunyikan sidebar'}
            aria-expanded={!tersembunyi}
            title={tersembunyi ? 'Tampilkan sidebar' : 'Sembunyikan sidebar'}
          >
            {tersembunyi ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
          </button>
          <div className={styles.headerJudul}>
            <span className={styles.headerTeks}>{halamanAktif}</span>
            <span className={styles.brandSmall}>{appName}</span>
          </div>
          <div className={styles.headerAksi}>
            {me.data?.user.nama && (
              <span className={styles.userBadge}>
                <UserCircle2 size={15} aria-hidden="true" />
                {me.data.user.nama}
              </span>
            )}
            <button
              type="button"
              className={styles.akun}
              onClick={() => setMenuTerbuka(true)}
              aria-label="Menu akun"
            >
              <UserCircle2 size={20} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className={styles.utama}>
          <Outlet />
        </main>
      </div>

      <nav className={styles.bottomBar} aria-label="Navigasi bawah">
        <NavLink
          to="/servis"
          className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemAktif : ''}`}
        >
          <ClipboardList size={20} aria-hidden="true" />
          <span>Servis</span>
        </NavLink>
        <NavLink
          to="/unit"
          className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemAktif : ''}`}
        >
          <CarFront size={20} aria-hidden="true" />
          <span>Unit</span>
        </NavLink>
        <NavLink
          to="/catat"
          className={({ isActive }) => `${styles.navItem} ${styles.catatTengah} ${isActive ? styles.navItemAktif : ''}`}
        >
          <Plus size={22} aria-hidden="true" />
          <span>Catat</span>
        </NavLink>
        <NavLink
          to="/laporan"
          className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemAktif : ''}`}
        >
          <BarChart3 size={20} aria-hidden="true" />
          <span>Laporan</span>
        </NavLink>
        <NavLink
          to="/bbm"
          className={({ isActive }) => `${styles.navItem} ${isActive ? styles.navItemAktif : ''}`}
        >
          <Fuel size={20} aria-hidden="true" />
          <span>BBM</span>
        </NavLink>
      </nav>

      <Sheet buka={menuTerbuka} judul="Menu" saatTutup={() => setMenuTerbuka(false)}>
        <div className={styles.menuAkun}>
          <Button penuh onClick={() => { setMenuTerbuka(false); navigate('/catat'); }}>
            <Plus size={18} aria-hidden="true" /> Catat servis
          </Button>
          <nav className={styles.sidebarNav} aria-label="Navigasi menu">
            {daftarNavigasi}
          </nav>
          <div className={styles.menuPemisah} />
          <div className={styles.pengguna}>
            <UserCircle2 size={16} aria-hidden="true" />
            <span>{me.data?.user.nama} ({me.data?.user.username}) · {me.data?.user.role}</span>
          </div>
          <Button
            varian="secondary"
            penuh
            onClick={() => {
              setMenuTerbuka(false);
              keluar.mutate();
            }}
            disabled={keluar.isPending}
          >
            <LogOut size={18} aria-hidden="true" /> Keluar
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => rpc<AuthMe>('auth.me'),
    retry: false,
  });

  if (me.isPending) {
    return (
      <div className={styles.muat} aria-busy="true">
        <div className="skeleton" style={{ height: 32, width: 220 }} />
        <div className="skeleton" style={{ height: 56, width: '100%' }} />
        <div className="skeleton" style={{ height: 56, width: '100%' }} />
      </div>
    );
  }

  if (me.isError) {
    if (me.error instanceof ApiError && me.error.code === 'UNAUTHORIZED') {
      return <NavigateKeLogin />;
    }
    return (
      <div className={styles.gagal}>
        <h1>Tidak dapat terhubung</h1>
        <p className="keterangan">Periksa koneksi lalu coba lagi.</p>
        <Button onClick={() => me.refetch()}>Coba lagi</Button>
      </div>
    );
  }

  return <>{children}</>;
}

function NavigateKeLogin() {
  return <Navigate to="/login" replace />;
}
