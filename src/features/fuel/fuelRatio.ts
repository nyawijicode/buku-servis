import type { JenisKendaraan } from '../../lib/types';

export type StatusEfisiensi = 'irit' | 'normal' | 'boros';

export interface InfoRasioBbm {
  rasioTeks: string;
  kmPerLiterTeks: string;
  penjelasan: string;
  status: StatusEfisiensi | null;
  labelStatus: string;
}

function isDiesel(jenisBbm: string): boolean {
  const s = jenisBbm.trim().toLowerCase();
  return s.includes('solar') || s.includes('dex');
}

export function evaluasiEfisiensi(
  kmPerLiter: number,
  jenisKendaraan?: JenisKendaraan,
  jenisBbm = ''
): { status: StatusEfisiensi | null; label: string } {
  if (!kmPerLiter || kmPerLiter <= 0) return { status: null, label: '' };

  if (jenisKendaraan === 'Motor') {
    if (kmPerLiter >= 40) return { status: 'irit', label: 'Irit' };
    if (kmPerLiter >= 25) return { status: 'normal', label: 'Normal' };
    return { status: 'boros', label: 'Boros' };
  }

  if (jenisKendaraan === 'Mobil') {
    if (isDiesel(jenisBbm)) {
      if (kmPerLiter >= 13) return { status: 'irit', label: 'Irit' };
      if (kmPerLiter >= 9) return { status: 'normal', label: 'Normal' };
      return { status: 'boros', label: 'Boros' };
    }
    if (kmPerLiter >= 12) return { status: 'irit', label: 'Irit' };
    if (kmPerLiter >= 8) return { status: 'normal', label: 'Normal' };
    return { status: 'boros', label: 'Boros' };
  }

  return { status: null, label: '' };
}

export function formatRasioBbm(
  kmPerLiter: number,
  jenisKendaraan?: JenisKendaraan,
  jenisBbm = ''
): InfoRasioBbm {
  if (!kmPerLiter || kmPerLiter <= 0) {
    return {
      rasioTeks: '—',
      kmPerLiterTeks: '0 km/L',
      penjelasan: 'Belum ada data konsumsi',
      status: null,
      labelStatus: '',
    };
  }
  const angka = kmPerLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const { status, label } = evaluasiEfisiensi(kmPerLiter, jenisKendaraan, jenisBbm);
  return {
    rasioTeks: `1:${angka}`,
    kmPerLiterTeks: `${angka} km/L`,
    penjelasan: `1 liter = ${angka} km`,
    status,
    labelStatus: label,
  };
}
