// Penyimpanan data lokal (localStorage) + data awal (seed).
// Semua akses data dari store.jsx lewat file ini. Saat backend siap, cukup ganti
// isi file ini (atau pakai src/lib/api.js) tanpa mengubah halaman.
import { addDays, today } from './utils';
import { demoAccounts } from './config';

export const DATA_KEY = 'gopa-gym-frontend:data-v2';
export const SESSION_KEY = 'gopa-gym-frontend:session-v2';

export const PAGE_KEYS = [
  'dashboard',
  'members',
  'packages',
  'memberships',
  'checkin',
  'attendance',
  'transactions',
  'analytics',
  'access',
];
export const ADMIN_DEFAULT = ['dashboard', 'members', 'packages', 'memberships', 'checkin', 'attendance', 'transactions'];

export const newQrToken = () =>
  Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

export function seed() {
  const t = today();
  const packages = [
    { id: 1, name: 'Basic', price: 150000, durationDays: 30, isActive: true },
    { id: 2, name: 'Standard', price: 300000, durationDays: 90, isActive: true },
    { id: 3, name: 'Premium', price: 550000, durationDays: 180, isActive: true },
  ];
  const rows = [
    ['GPA-0001', 'Arif Rahman', '0812-1000-0001', -10, 1],
    ['GPA-0002', 'Sinta Dewi', '0812-1000-0002', -30, 2],
    ['GPA-0003', 'Bagas Wirawan', '0812-1000-0003', -100, 3],
    ['GPA-0004', 'Citra Dewi', '0812-1000-0004', -45, 1],
    ['GPA-0005', 'Dimas Saputra', '0812-1000-0005', -5, 2],
  ];
  const members = rows.map(([code, name, phone, offset], i) => ({
    id: i + 1,
    code,
    name,
    phone,
    email: '',
    photo: null,
    joinDate: addDays(t, offset),
    qrToken: newQrToken(),
  }));
  const memberships = rows.map(([, , , offset, pkgId], i) => {
    const pkg = packages.find((p) => p.id === pkgId);
    const start = addDays(t, offset);
    return {
      id: i + 1,
      memberId: i + 1,
      packageId: pkgId,
      start,
      end: addDays(start, pkg.durationDays),
      type: 'Aktivasi',
      createdAt: start,
    };
  });
  const transactions = rows.map(([, , , offset, pkgId], i) => {
    const pkg = packages.find((p) => p.id === pkgId);
    return {
      id: i + 1,
      memberId: i + 1,
      amount: pkg.price,
      method: 'Tunai',
      date: addDays(t, offset),
      note: `Aktivasi ${pkg.name}`,
    };
  });
  const attendance = [
    { id: 1, memberId: 1, date: addDays(t, -1), time: '08:12:00' },
    { id: 2, memberId: 2, date: addDays(t, -1), time: '07:50:00' },
    { id: 3, memberId: 5, date: addDays(t, -2), time: '18:03:00' },
  ];
  const users = demoAccounts.map(({ email, password, role, name, memberId }) => ({
    email,
    password,
    role,
    name,
    memberId,
  }));
  return {
    packages,
    members,
    memberships,
    transactions,
    attendance,
    users,
    permissions: { admin: ADMIN_DEFAULT },
  };
}

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}


// Pastikan akun demo (Admin, Owner, Member) selalu ada, termasuk di data lama.
function withDemoUsers(users = []) {
  const have = new Set(users.map((u) => u.email.toLowerCase()));
  const missing = demoAccounts
    .filter((a) => !have.has(a.email.toLowerCase()))
    .map(({ email, password, role, name, memberId }) => ({ email, password, role, name, memberId }));
  return [...users, ...missing];
}

export function loadData() {
  const d = read(DATA_KEY) || seed();
  return {
    ...d,
    users: withDemoUsers(d.users),
    packages: d.packages.map((p) => (p.isActive === undefined ? { ...p, isActive: true } : p)),
    members: d.members.map((m) => (m.qrToken ? m : { ...m, qrToken: newQrToken() })),
  };
}

export function saveData(data) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

// Sesi hanya di sessionStorage: hilang saat tab ditutup. Sesi lama di localStorage dibersihkan.
export function loadSession() {
  localStorage.removeItem(SESSION_KEY);
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}