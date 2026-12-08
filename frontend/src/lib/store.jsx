import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  addDays,
  currentMembership,
  isMemberActive,
  isPackageActive,
  memberHasHistory,
  MEMBERSHIP_TYPE_LABEL,
  nextCode,
  nextId,
  nowTime,
  statusOf,
  today,
} from './utils';
import { PAGE_KEYS, loadData, loadSession, newQrToken, saveData, saveSession } from './localData';
import { api as backend, isApiConfigured } from './api';

export { PAGE_KEYS, newQrToken };

export const homeFor = (role) => (role === 'member' ? '/member' : '/admin');

export const qrValueOf = (m) => (m?.qrToken ? `${m.memberCode}|${m.qrToken}` : m?.memberCode ?? '');

// Membaca hasil scan "KODE" atau "KODE|TOKEN" lalu menilai apakah check-in boleh dilakukan.
function evaluateScan(d, raw) {
  const text = (raw || '').trim();
  if (!text) return { ok: false, msg: 'Masukkan kode QR/barcode anggota.' };
  const [code, token] = text.toUpperCase().split('|');
  const member = d.members.find((x) => x.memberCode === code);
  if (!member) return { ok: false, msg: `QR Code "${code}" tidak dikenal.` };
  if (!isMemberActive(member)) return { ok: false, msg: `${member.fullName} sudah dinonaktifkan. Check-in ditolak.` };
  if (token !== undefined && token !== member.qrToken) {
    return { ok: false, msg: `QR ${member.fullName} sudah tidak berlaku. Minta anggota menampilkan QR terbaru.` };
  }
  const status = statusOf(d.memberships, member.id);
  const membership = currentMembership(d.memberships, member.id);
  const pkg = membership ? d.packages.find((p) => p.id === membership.packageId) : null;
  const alreadyToday = d.attendance.some((a) => a.memberId === member.id && a.date === today());
  const lastCheckin =
    d.attendance
      .filter((a) => a.memberId === member.id)
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0] || null;

  let blocked = null;
  if (status !== 'active') {
    blocked = `${member.fullName}: membership ${status === 'none' ? 'belum tersedia' : 'sudah kedaluwarsa'}. Check-in ditolak.`;
  } else if (alreadyToday) {
    blocked = `${member.fullName} sudah check-in hari ini.`;
  }
  return { ok: true, raw: text, member, status, membership, pkg, lastCheckin, blocked };
}

const StoreCtx = createContext(null);

export function StoreProvider({ children }) {
  const [data, setData] = useState(loadData);
  const [session, setSession] = useState(loadSession);

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    saveSession(session);
  }, [session]);

  // Paket diambil dari backend kalau VITE_API_URL diisi. Data lain tetap lokal.
  const refreshPackages = () =>
    backend.packages.list().then((packages) => setData((d) => ({ ...d, packages })));

  useEffect(() => {
    if (!isApiConfigured()) return;
    refreshPackages().catch((err) => console.error(err.message));
  }, []);

  const api = useMemo(() => {
    const patch = (key, fn) => setData((d) => ({ ...d, [key]: fn(d[key]) }));

    return {
      data,
      session,

      login(email, password) {
        const u = data.users.find(
          (x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password,
        );
        if (!u) return { ok: false, msg: 'Email atau password salah.' };
        const owner = u.memberId ? data.members.find((m) => m.id === u.memberId) : null;
        if (owner && !isMemberActive(owner)) {
          return { ok: false, msg: 'Akun anggota ini sudah dinonaktifkan. Hubungi admin Gopa Gym.' };
        }
        setSession({ email: u.email, role: u.role, name: u.name, memberId: u.memberId ?? null });
        return { ok: true };
      },

      logout() {
        setSession(null);
      },

      can(page) {
  return session?.role === 'admin';
      },

      saveMember(form) {
        const { password, ...member } = form;
        const email = (member.email || '').trim().toLowerCase();
        const takenBy = data.users.find((u) => u.email.toLowerCase() === email && u.memberId !== member.id);
        if (email && takenBy) return { ok: false, msg: 'Email ini sudah dipakai akun lain.' };
        if (!member.id && !password) return { ok: false, msg: 'Password akun member wajib diisi.' };

        const existingUser = member.id ? data.users.find((u) => u.memberId === member.id) : null;
        const id = member.id || nextId(data.members);

        setData((d) => {
          const members = member.id
            ? d.members.map((m) => (m.id === member.id ? { ...m, ...member } : m))
            : [
                ...d.members,
                {
                  ...member,
                  id,
                  memberCode: nextCode(d.members),
                  joinedAt: today(),
                  qrToken: newQrToken(),
                },
              ];

          let users = d.users;
          if (existingUser) {
            users = users.map((u) =>
              u.memberId === id
                ? {
                    ...u,
                    email: email || u.email,
                    name: member.fullName,
                    ...(password ? { password } : {}),
                  }
                : u,
            );
          } else if (email && password) {
            users = [...users, { email, password, role: 'member', name: member.fullName, memberId: id }];
          }
          return { ...d, members, users };
        });
        return { ok: true, id };
      },

      // Hapus permanen hanya untuk anggota tanpa riwayat (mis. salah input).
      deleteMember(id) {
        if (memberHasHistory(data, id)) {
          return { ok: false, msg: 'Anggota punya riwayat membership, transaksi, atau kehadiran. Nonaktifkan saja.' };
        }
        setData((d) => ({
          ...d,
          members: d.members.filter((m) => m.id !== id),
          users: d.users.filter((u) => u.memberId !== id),
        }));
        return { ok: true };
      },

      // Soft delete: data dan riwayat tetap ada, anggota tidak bisa login atau check-in.
      deactivateMember(id) {
        patch('members', (list) => list.map((m) => (m.id === id ? { ...m, deletedAt: today() } : m)));
      },

      reactivateMember(id) {
        patch('members', (list) => list.map((m) => (m.id === id ? { ...m, deletedAt: null } : m)));
      },

      savePackage(form) {
        if (isApiConfigured()) {
          const body = { name: form.name, price: form.price, durationDays: form.durationDays };
          const req = form.id ? backend.packages.update(form.id, body) : backend.packages.create(body);
          req.then(refreshPackages).catch((err) => window.alert(err.message));
          return form.id ?? null;
        }
        if (form.id) {
          patch('packages', (list) => list.map((p) => (p.id === form.id ? { ...p, ...form } : p)));
          return form.id;
        }
        const id = nextId(data.packages);
        patch('packages', (list) => [...list, { ...form, id: nextId(list), isActive: true }]);
        return id;
      },

      // Paket tidak dihapus karena masih dipakai riwayat membership.
      setPackageActive(id, isActive) {
        if (isApiConfigured()) {
          const p = data.packages.find((x) => String(x.id) === String(id));
          if (!p) return;
          backend.packages
            .update(id, {
              name: p.name,
              price: p.price,
              durationDays: p.durationDays,
              ...(p.description ? { description: p.description } : {}),
              isActive,
            })
            .then(refreshPackages)
            .catch((err) => window.alert(err.message));
          return;
        }
        patch('packages', (list) => list.map((p) => (p.id === id ? { ...p, isActive } : p)));
      },

      activateMembership({ memberId, packageId, start, payment }) {
        const pkg = data.packages.find((p) => String(p.id) === String(packageId));
        if (!pkg) return { ok: false, msg: 'Paket tidak ditemukan.' };
        if (!isPackageActive(pkg)) return { ok: false, msg: `Paket ${pkg.name} sudah nonaktif. Pilih paket lain.` };
        const member = data.members.find((m) => m.id === memberId);
        if (!member || !isMemberActive(member)) return { ok: false, msg: 'Anggota tidak aktif.' };
        const cur = currentMembership(data.memberships, memberId);
        const isRenewal = !!cur && cur.endDate > start;
        const from = isRenewal ? cur.endDate : start;
        const type = isRenewal ? 'renewal' : 'activation';
        const id = nextId(data.memberships);
        setData((d) => ({
          ...d,
          memberships: [
            ...d.memberships,
            {
              id,
              memberId,
              packageId: pkg.id,
              type,
              startDate: from,
              endDate: addDays(from, pkg.durationDays),
              createdAt: today(),
            },
          ],
          transactions:
            payment && payment.amount > 0
              ? [
                  ...d.transactions,
                  {
                    id: nextId(d.transactions),
                    memberId,
                    amount: payment.amount,
                    method: payment.method,
                    paidAt: start,
                    note: `${MEMBERSHIP_TYPE_LABEL[type]} ${pkg.name}`,
                  },
                ]
              : d.transactions,
        }));
        return { ok: true, id, type: MEMBERSHIP_TYPE_LABEL[type] };
      },

      addTransaction(tx) {
        patch('transactions', (list) => [...list, { ...tx, id: nextId(list) }]);
      },

      deleteAttendance(id) {
        patch('attendance', (list) => list.filter((a) => a.id !== id));
      },

      // Langkah 1 check-in: cek QR dan nilai kelayakannya. Belum menyimpan apa pun.
      // Petugas mencocokkan wajah dengan foto, lalu memanggil checkIn() untuk konfirmasi.
      lookupMember(raw) {
        return evaluateScan(data, raw);
      },

      // Langkah 2 check-in: simpan kehadiran setelah petugas menyatakan wajah cocok.
      checkIn(raw) {
        const res = evaluateScan(data, raw);
        if (!res.ok) return res;
        if (res.blocked) return { ok: false, msg: res.blocked };
        const m = res.member;
        setData((d) => ({
          ...d,
          attendance: [
            ...d.attendance,
            { id: nextId(d.attendance), memberId: m.id, date: today(), time: nowTime() },
          ],
          members: d.members.map((x) => (x.id === m.id ? { ...x, qrToken: newQrToken() } : x)),
        }));
        return { ok: true, msg: `Check-in ${m.fullName} berhasil. QR anggota sudah diganti.` };
      },
    };
  }, [data, session]);

  return <StoreCtx.Provider value={api}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);