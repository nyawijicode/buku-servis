import { describe, expect, it } from 'vitest';
import { bacaFilter, filterAktif, keFilterParams, tulisFilter, type UrlFilters } from '../src/lib/filters';

describe('filter URL', () => {
  it('memakai semua periode bila tidak ada parameter', () => {
    const f = bacaFilter(new URLSearchParams());
    expect(f).toEqual({ unit: [], dari: '', sampai: '', jenis: '', kategori: '', user: '', page: 1 });
    expect(filterAktif(f)).toBe(false);
  });

  it('membaca dan menulis filter secara berulang (round trip)', () => {
    const asli: UrlFilters = {
      unit: ['KND-001', 'KND-003'],
      dari: '2026-07-01',
      sampai: '2026-12-31',
      jenis: 'Motor',
      kategori: 'KTG-01',
      user: 'USR-002',
      page: 2,
    };
    const f = bacaFilter(new URLSearchParams(tulisFilter(asli)));
    expect(f).toEqual(asli);
    expect(filterAktif(f)).toBe(true);
    expect(keFilterParams(f)).toEqual({
      kendaraan_ids: ['KND-001', 'KND-003'],
      dari: '2026-07-01',
      sampai: '2026-12-31',
      jenis: 'Motor',
      kategori_id: 'KTG-01',
      created_by: 'USR-002',
    });
  });

  it('mengabaikan halaman kosong atau nol', () => {
    expect(bacaFilter(new URLSearchParams('page=0'))).toMatchObject({ page: 1 });
    expect(tulisFilter(bacaFilter(new URLSearchParams('page=1')))).toBe('');
  });
});
