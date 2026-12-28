const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatRupiah(nilai: number | null | undefined): string {
  const angka = Math.round(Number(nilai) || 0);
  return 'Rp' + String(Math.abs(angka)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatAngka(nilai: number | null | undefined): string {
  return String(Math.round(Number(nilai) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '—';
  const [tahun, bulan, hari] = iso.slice(0, 10).split('-').map(Number);
  const nama = BULAN_PENDEK[bulan - 1];
  if (!nama) return iso.slice(0, 10);
  return `${hari} ${nama} ${tahun}`;
}

export function formatWaktu(iso: string | null | undefined): string {
  if (!iso) return '—';
  return formatDate(iso) + (iso.length > 10 ? ', ' + iso.slice(11, 16) : '');
}

export function formatOdometer(nilai: number | null | undefined): string {
  return formatAngka(nilai || 0) + ' km';
}

export function formatMoneyInput(nilai: number | string | null | undefined): string {
  if (nilai === '' || nilai === null || nilai === undefined) return '';
  const n = Number(nilai);
  if (!isFinite(n) || n === 0) return '';
  return formatAngka(n);
}

export function parseMoneyInput(teks: string): number {
  const bersih = String(teks || '').replace(/[^0-9]/g, '');
  return bersih ? Number(bersih) : 0;
}

function isoLokal(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function hariIniIso(): string {
  return isoLokal(new Date());
}

export function awalBulanIniIso(): string {
  const d = new Date();
  return isoLokal(new Date(d.getFullYear(), d.getMonth(), 1));
}

export function tambahHariIso(iso: string, hari: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoLokal(new Date(y, m - 1, d + hari));
}

export function periodeLabel(dari: string, sampai: string): string {
  if (dari && sampai) return `${formatDate(dari)} – ${formatDate(sampai)}`;
  if (dari) return `Mulai ${formatDate(dari)}`;
  if (sampai) return `Sampai ${formatDate(sampai)}`;
  return 'Semua periode';
}
