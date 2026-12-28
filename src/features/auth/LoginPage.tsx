import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '../../components/Button';
import { Field, TextInput } from '../../components/Field';
import { ApiError, rpc } from '../../lib/api';
import type { AuthMe } from '../../lib/types';
import styles from './LoginPage.module.css';

interface LoginHasil extends AuthMe {
  sessionToken?: string;
  expiresInSeconds?: number;
}

export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [tampil, setTampil] = useState(false);
  const [pesanError, setPesanError] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const config = useQuery({
    queryKey: ['config'],
    queryFn: () => rpc<{ appName: string }>('auth.config'),
    staleTime: 60_000,
  });

  const masuk = useMutation({
    mutationFn: () => rpc<LoginHasil>('auth.login', { username, password }),
    onSuccess: async (data) => {
      setPesanError('');
      queryClient.setQueryData(['me'], { user: data.user, appName: data.appName });
      navigate('/', { replace: true });
    },
    onError: (err) => {
      setPesanError(
        err instanceof ApiError && err.code === 'UNAUTHORIZED'
          ? 'Username atau password salah'
          : err instanceof ApiError
            ? err.message
            : 'Belum tersambung ke server. Periksa koneksi lalu coba lagi.'
      );
    },
  });

  const padaKirim = (e: FormEvent) => {
    e.preventDefault();
    setPesanError('');
    masuk.mutate();
  };

  return (
    <div className={styles.halaman}>
      <form className={styles.kolom} onSubmit={padaKirim}>
        <div>
          <h1 className={styles.judul}>{config.data?.appName || 'Buku Servis'}</h1>
          <p className={styles.subjudul}>Pencatatan perawatan motor dan mobil</p>
        </div>

        {pesanError && <div className={styles.error} role="alert">{pesanError}</div>}

        <Field label="Username" htmlFor="username" wajib>
          <TextInput
            id="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={masuk.isPending}
          />
        </Field>

        <Field label="Password" htmlFor="password" wajib>
          <div className={styles.passwordWrap}>
            <TextInput
              id="password"
              type={tampil ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={masuk.isPending}
            />
            <button
              type="button"
              className={styles.tampilkan}
              onClick={() => setTampil((v) => !v)}
              aria-label={tampil ? 'Sembunyikan password' : 'Tampilkan password'}
              aria-pressed={tampil}
            >
              {tampil ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </Field>

        <Button type="submit" penuh disabled={masuk.isPending}>
          {masuk.isPending ? 'Masuk…' : 'Masuk'}
        </Button>
      </form>
    </div>
  );
}
