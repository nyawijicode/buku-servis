import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { Field, SelectInput, TextInput } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import type { FuelConfig, UserSummary, Vehicle } from '../../lib/types';
import styles from '../transactions/FilterSheet.module.css';

export interface FuelUrlFilters {
  unit: string[];
  dari: string;
  sampai: string;
  jenis: string;
  jenisBbm: string;
  user: string;
  page: number;
}

export function bacaFuelFilter(search: URLSearchParams): FuelUrlFilters {
  return {
    unit: (search.get('unit') || '').split(',').filter(Boolean),
    dari: search.get('dari') || '',
    sampai: search.get('sampai') || '',
    jenis: search.get('jenis') || '',
    jenisBbm: search.get('bbm') || '',
    user: search.get('user') || '',
    page: Math.max(1, Number(search.get('page')) || 1),
  };
}

export function tulisFuelFilter(f: FuelUrlFilters): string {
  const p = new URLSearchParams();
  if (f.unit.length) p.set('unit', f.unit.join(','));
  if (f.dari) p.set('dari', f.dari);
  if (f.sampai) p.set('sampai', f.sampai);
  if (f.jenis) p.set('jenis', f.jenis);
  if (f.jenisBbm) p.set('bbm', f.jenisBbm);
  if (f.user) p.set('user', f.user);
  if (f.page > 1) p.set('page', String(f.page));
  return p.toString();
}

export function fuelFilterAktif(f: FuelUrlFilters): boolean {
  return Boolean(f.unit.length || f.dari || f.sampai || f.jenis || f.jenisBbm || f.user);
}

interface Props {
  buka: boolean;
  filter: FuelUrlFilters;
  kendaraan: Vehicle[];
  konfigurasiBbm: FuelConfig[];
  users?: UserSummary[];
  padaUbah: (perubahan: Partial<FuelUrlFilters>) => void;
  padaHapus: () => void;
  padaTutup: () => void;
}

export function FuelFilterSheet({
  buka, filter, kendaraan, konfigurasiBbm, users, padaUbah, padaHapus, padaTutup,
}: Props) {
  return (
    <Sheet buka={buka} judul="Filter riwayat BBM" saatTutup={padaTutup}>
      <div className={styles.gridFilter}>
        <Field label="Rentang tanggal">
          <div className={styles.rentang}>
            <TextInput
              type="date"
              aria-label="Dari tanggal"
              value={filter.dari}
              onChange={(e) => padaUbah({ dari: e.target.value })}
            />
            <TextInput
              type="date"
              aria-label="Sampai tanggal"
              value={filter.sampai}
              onChange={(e) => padaUbah({ sampai: e.target.value })}
            />
          </div>
        </Field>
        <Field label="Jenis kendaraan">
          <SelectInput value={filter.jenis} onChange={(e) => padaUbah({ jenis: e.target.value })}>
            <option value="">Semua jenis</option>
            <option value="Motor">Motor</option>
            <option value="Mobil">Mobil</option>
          </SelectInput>
        </Field>
        <Field label="Jenis BBM">
          <SelectInput value={filter.jenisBbm} onChange={(e) => padaUbah({ jenisBbm: e.target.value })}>
            <option value="">Semua jenis BBM</option>
            {konfigurasiBbm.map((b) => (
              <option key={b.bbm_id} value={b.jenis_bbm}>{b.jenis_bbm}</option>
            ))}
          </SelectInput>
        </Field>
        {users && users.length > 0 && (
          <Field label="Pembuat data (User)">
            <SelectInput value={filter.user} onChange={(e) => padaUbah({ user: e.target.value })}>
              <option value="">Semua user</option>
              {users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.nama || u.username} ({u.role})
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
      </div>
      <Field label="Unit kendaraan">
        <div className={styles.daftarUnit}>
          {kendaraan.map((v) => (
            <label className={styles.pilihUnit} key={v.kendaraan_id}>
              <input
                type="checkbox"
                checked={filter.unit.includes(v.kendaraan_id)}
                onChange={(e) => {
                  const next = e.target.checked
                    ? [...filter.unit, v.kendaraan_id]
                    : filter.unit.filter((id) => id !== v.kendaraan_id);
                  padaUbah({ unit: next });
                }}
              />
              <ChipPlat plat={v.plat_nomor} />
              <span>{v.nama_unit}{v.status !== 'Aktif' ? ' (Tidak Aktif)' : ''}</span>
            </label>
          ))}
        </div>
      </Field>
      <div className={styles.aksi}>
        <Button varian="secondary" onClick={padaHapus}>Hapus filter</Button>
        <Button onClick={padaTutup}>Terapkan</Button>
      </div>
    </Sheet>
  );
}
