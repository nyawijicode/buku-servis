import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { Field, MoneyInput, TextInput } from '../../components/Field';
import { Sheet } from '../../components/Sheet';
import { ErrorState, SkeletonList } from '../../components/States';
import { pakaiToast } from '../../components/Toast';
import { ApiError, rpc } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import type { AuthMe, FuelConfig } from '../../lib/types';
import styles from './FuelConfigSheet.module.css';

interface Props {
  buka: boolean;
  padaTutup: () => void;
}

export function FuelConfigSheet({ buka, padaTutup }: Props) {
  const queryClient = useQueryClient();
  const { tampil } = pakaiToast();
  const me = useQuery({ queryKey: ['me'], queryFn: () => rpc<AuthMe>('auth.me') });
  const isAdmin = me.data?.user.role === 'admin';

  const daftar = useQuery({
    queryKey: ['fuel', 'config'],
    queryFn: () => rpc<FuelConfig[]>('fuel.configList'),
    enabled: buka,
  });

  const [editId, setEditId] = useState('');
  const [editHarga, setEditHarga] = useState(0);
  const [baruNama, setBaruNama] = useState('');
  const [baruHarga, setBaruHarga] = useState(0);
  const [tambahBuka, setTambahBuka] = useState(false);

  const simpan = useMutation({
    mutationFn: (payload: { bbm_id?: string; jenis_bbm: string; harga_per_liter: number; status?: 'Aktif' | 'Tidak Aktif' }) =>
      rpc<FuelConfig>('fuel.configSave', payload),
    onSuccess: async () => {
      setEditId('');
      setTambahBuka(false);
      setBaruNama('');
      setBaruHarga(0);
      await queryClient.invalidateQueries({ queryKey: ['fuel', 'config'] });
      tampil('Harga BBM diperbarui.', 'sukses');
    },
    onError: (err) => tampil(err instanceof ApiError ? err.message : 'Gagal menyimpan harga BBM.', 'error'),
  });

  return (
    <Sheet buka={buka} judul="Konfigurasi harga BBM" saatTutup={padaTutup}>
      <div className={styles.wadah}>
        <p className="keterangan">
          Harga per liter dipakai untuk menghitung otomatis jumlah liter dari nominal pengisian.
          {!isAdmin && ' Hanya admin yang dapat mengubah harga dasar.'}
        </p>

        {daftar.isPending && <SkeletonList jumlah={4} />}
        {daftar.isError && <ErrorState pesan="Gagal memuat harga BBM." padaUlang={() => daftar.refetch()} />}

        {daftar.isSuccess && (
          <div className={styles.daftar}>
            {daftar.data.map((b) => (
              <div key={b.bbm_id} className={styles.baris}>
                <div className={styles.kiri}>
                  <strong>{b.jenis_bbm}</strong>
                  <span className="keterangan">{formatRupiah(b.harga_per_liter)} / liter</span>
                </div>
                {isAdmin && editId !== b.bbm_id && (
                  <Button
                    varian="secondary"
                    ukuran="small"
                    onClick={() => {
                      setEditId(b.bbm_id);
                      setEditHarga(b.harga_per_liter);
                    }}
                  >
                    Ubah
                  </Button>
                )}
                {isAdmin && editId === b.bbm_id && (
                  <div className={styles.editRow}>
                    <MoneyInput
                      aria-label={`Harga ${b.jenis_bbm}`}
                      nilai={editHarga}
                      padaUbah={setEditHarga}
                    />
                    <Button
                      ukuran="small"
                      disabled={simpan.isPending || editHarga < 100}
                      onClick={() => simpan.mutate({
                        bbm_id: b.bbm_id,
                        jenis_bbm: b.jenis_bbm,
                        harga_per_liter: editHarga,
                        status: b.status,
                      })}
                    >
                      Simpan
                    </Button>
                    <Button varian="ghost" ukuran="small" onClick={() => setEditId('')}>Batal</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {isAdmin && !tambahBuka && (
          <Button varian="secondary" onClick={() => setTambahBuka(true)}>
            Tambah jenis BBM
          </Button>
        )}

        {isAdmin && tambahBuka && (
          <div className={styles.tambahBox}>
            <Field label="Nama jenis BBM" htmlFor="bbm-baru-nama">
              <TextInput
                id="bbm-baru-nama"
                placeholder="Contoh: Shell Super"
                value={baruNama}
                onChange={(e) => setBaruNama(e.target.value)}
              />
            </Field>
            <Field label="Harga per liter">
              <MoneyInput nilai={baruHarga} padaUbah={setBaruHarga} />
            </Field>
            <div className={styles.aksiTambah}>
              <Button varian="secondary" ukuran="small" onClick={() => setTambahBuka(false)}>Batal</Button>
              <Button
                ukuran="small"
                disabled={simpan.isPending || !baruNama.trim() || baruHarga < 100}
                onClick={() => simpan.mutate({
                  jenis_bbm: baruNama.trim(),
                  harga_per_liter: baruHarga,
                  status: 'Aktif',
                })}
              >
                Simpan BBM baru
              </Button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
