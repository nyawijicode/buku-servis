import { describe, expect, it } from 'vitest';
import {
  formatAngka,
  formatDate,
  formatMoneyInput,
  formatOdometer,
  formatRupiah,
  formatWaktu,
  parseMoneyInput,
  periodeLabel,
  tambahHariIso,
} from '../src/lib/format';

describe('format', () => {
  it('memformat rupiah dan angka sesuai konvensi Indonesia', () => {
    expect(formatRupiah(45000)).toBe('Rp45.000');
    expect(formatRupiah(1250500)).toBe('Rp1.250.500');
    expect(formatRupiah(0)).toBe('Rp0');
    expect(formatRupiah(null)).toBe('Rp0');
    expect(formatAngka(12500)).toBe('12.500');
  });

  it('memformat tanggal, waktu, dan odometer', () => {
    expect(formatDate('2026-12-22')).toBe('22 Des 2026');
    expect(formatDate('2026-01-05T09:30:00+07:00')).toBe('5 Jan 2026');
    expect(formatDate('')).toBe('—');
    expect(formatWaktu('2026-12-22T14:07:00+07:00')).toBe('22 Des 2026, 14:07');
    expect(formatOdometer(12500)).toBe('12.500 km');
  });

  it('mengonversi input uang dua arah', () => {
    expect(formatMoneyInput(45000)).toBe('45.000');
    expect(formatMoneyInput(0)).toBe('');
    expect(formatMoneyInput('')).toBe('');
    expect(parseMoneyInput('45.000')).toBe(45000);
    expect(parseMoneyInput('Rp 1.250.500,-')).toBe(1250500);
    expect(parseMoneyInput('abc')).toBe(0);
  });

  it('menampilkan label periode dan menambah hari', () => {
    expect(periodeLabel('', '')).toBe('Semua periode');
    expect(periodeLabel('2026-07-01', '')).toBe('Mulai 1 Jul 2026');
    expect(periodeLabel('', '2026-12-31')).toBe('Sampai 31 Des 2026');
    expect(periodeLabel('2026-07-01', '2026-12-31')).toBe('1 Jul 2026 – 31 Des 2026');
    expect(tambahHariIso('2026-12-30', 3)).toBe('2027-01-02');
  });
});
