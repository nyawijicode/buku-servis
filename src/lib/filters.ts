import type { FilterParams } from './types';

export interface UrlFilters {
  unit: string[];
  dari: string;
  sampai: string;
  jenis: string;
  kategori: string;
  user: string;
  page: number;
}

export function bacaFilter(search: URLSearchParams): UrlFilters {
  return {
    unit: (search.get('unit') || '').split(',').filter(Boolean),
    dari: search.get('dari') || '',
    sampai: search.get('sampai') || '',
    jenis: search.get('jenis') || '',
    kategori: search.get('kategori') || '',
    user: search.get('user') || '',
    page: Math.max(1, Number(search.get('page')) || 1),
  };
}

export function tulisFilter(f: UrlFilters): string {
  const p = new URLSearchParams();
  if (f.unit.length) p.set('unit', f.unit.join(','));
  if (f.dari) p.set('dari', f.dari);
  if (f.sampai) p.set('sampai', f.sampai);
  if (f.jenis) p.set('jenis', f.jenis);
  if (f.kategori) p.set('kategori', f.kategori);
  if (f.user) p.set('user', f.user);
  if (f.page > 1) p.set('page', String(f.page));
  return p.toString();
}

export function keFilterParams(f: UrlFilters): FilterParams {
  return {
    kendaraan_ids: f.unit,
    dari: f.dari,
    sampai: f.sampai,
    jenis: f.jenis,
    kategori_id: f.kategori,
    created_by: f.user || undefined,
  };
}

export function filterAktif(f: UrlFilters): boolean {
  return Boolean(f.unit.length || f.dari || f.sampai || f.jenis || f.kategori || f.user);
}
