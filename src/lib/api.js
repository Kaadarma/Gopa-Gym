// Klien HTTP untuk backend Gopa Gym (REST, prefix /api/v1).
// Alamat diatur lewat VITE_API_URL. Kalau kosong, aplikasi tetap memakai data lokal
// (src/lib/localData.js), jadi file ini aman dibiarkan tidak terpakai.
//
// Format respons backend:
//   { status: 'success', message?, data? }  -> berhasil
//   { status: 'fail' | 'error', message }   -> gagal (4xx / 5xx)
import { config } from './config';

const AUTH_STORAGE_KEY = 'gopa-gym-frontend:auth-v1';

export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

export const isApiConfigured = () => Boolean(config.apiUrl);

// Token login (JWT) disimpan terpisah dari data aplikasi. Backend auth belum tersedia.
export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(AUTH_STORAGE_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, token);
    } catch {
      // abaikan: penyimpanan penuh atau diblokir
    }
  },
  clear() {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // abaikan
    }
  },
};

export async function request(path, { method = 'GET', body, query, signal } = {}) {
  if (!isApiConfigured()) {
    throw new ApiError('Alamat backend belum diisi. Set VITE_API_URL di .env.local.');
  }

  const qs = query
    ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null))}`
    : '';
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${config.apiUrl}/api/v1${path}${qs}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Tidak bisa terhubung ke server. Periksa koneksi atau alamat backend.');
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    // respons tanpa body JSON
  }

  if (!res.ok || payload?.status !== 'success') {
    throw new ApiError(payload?.message || `Permintaan gagal (${res.status}).`, res.status, payload);
  }
  return payload.data ?? null;
}

// Endpoint yang sudah ada di backend saat ini.
export const api = {
  health: () => request('/health'),

  packages: {
    // activeOnly=true untuk dropdown pilih paket
    list: async ({ activeOnly = false, signal } = {}) =>
      (await request('/packages', { query: activeOnly ? { active: 'true' } : undefined, signal })).packages,
    get: async (id) => (await request(`/packages/${id}`)).package,
    create: async (body) => (await request('/packages', { method: 'POST', body })).package,
    update: async (id, body) => (await request(`/packages/${id}`, { method: 'PUT', body })).package,
    // Backend menonaktifkan paket (tidak menghapus). Untuk mengaktifkan lagi pakai update({ isActive: true }).
    deactivate: (id) => request(`/packages/${id}`, { method: 'DELETE' }),
  },
};