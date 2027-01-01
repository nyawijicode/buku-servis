export type RpcAction =
  | 'auth.config'
  | 'auth.login'
  | 'auth.logout'
  | 'auth.me'
  | 'users.list'
  | 'users.save'
  | 'users.delete'
  | 'vehicles.list'
  | 'vehicles.save'
  | 'vehicles.setStatus'
  | 'transactions.list'
  | 'transactions.get'
  | 'transactions.save'
  | 'transactions.cancel'
  | 'receipts.upload'
  | 'receipts.getImage'
  | 'receipts.discard'
  | 'categories.list'
  | 'categories.save'
  | 'fuel.configList'
  | 'fuel.configSave'
  | 'fuel.list'
  | 'fuel.get'
  | 'fuel.lastOdometer'
  | 'fuel.save'
  | 'fuel.cancel'
  | 'reports.summary';

export class ApiError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

export async function rpc<T>(action: RpcAction, payload: object = {}): Promise<T> {
  let respons: Response;
  try {
    respons = await fetch('/api/rpc', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, payload }),
    });
  } catch {
    throw new ApiError('SERVER', 'Belum tersimpan. Periksa koneksi lalu coba lagi.');
  }

  let jawaban: { ok: boolean; data?: T; error?: { code: string; message: string } };
  try {
    jawaban = await respons.json();
  } catch {
    throw new ApiError('SERVER', 'Belum tersimpan. Periksa koneksi lalu coba lagi.');
  }

  if (!jawaban.ok) {
    throw new ApiError(jawaban.error?.code || 'SERVER', jawaban.error?.message || 'Terjadi kesalahan pada server.');
  }
  return jawaban.data as T;
}

export function requestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'req-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}
