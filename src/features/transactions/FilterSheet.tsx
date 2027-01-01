import { Button } from '../../components/Button';
import { ChipPlat } from '../../components/ChipPlat';
import { Field, SelectInput, TextInput } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import type { UrlFilters } from '../../lib/filters';
import type { Category, UserSummary, Vehicle } from '../../lib/types';
import styles from './FilterSheet.module.css';

interface Props {
  buka: boolean;
  filter: UrlFilters;
  kendaraan: Vehicle[];
  kategori: Category[];
  users?: UserSummary[];
  padaUbah: (perubahan: Partial<UrlFilters>) => void;
  padaHapus: () => void;
  padaTutup: () => void;
}

export function FilterSheet({
  buka, filter, kendaraan, kategori, users, padaUbah, padaHapus, padaTutup,
}: Props) {
  return (
    <Sheet buka={buka} judul="Filter riwayat" saatTutup={padaTutup}>
      <div className={styles.gridFilter}>
        <Field label="Rentang tanggal">
          <div className={styles.rentang}>
            <TextInput type="date" aria-label="Dari tanggal" value={filter.dari}
              onChange={(e) => padaUbah({ dari: e.target.value })} />
            <TextInput type="date" aria-label="Sampai tanggal" value={filter.sampai}
              onChange={(e) => padaUbah({ sampai: e.target.value })} />
          </div>
        </Field>
        <Field label="Jenis kendaraan">
          <SelectInput value={filter.jenis} onChange={(e) => padaUbah({ jenis: e.target.value })}>
            <option value="">Semua jenis</option>
            <option value="Motor">Motor</option>
            <option value="Mobil">Mobil</option>
          </SelectInput>
        </Field>
        <Field label="Kategori">
          <SelectInput value={filter.kategori} onChange={(e) => padaUbah({ kategori: e.target.value })}>
            <option value="">Semua kategori</option>
            {kategori.map((k) => (
              <option key={k.kategori_id} value={k.kategori_id}>{k.nama}</option>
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
