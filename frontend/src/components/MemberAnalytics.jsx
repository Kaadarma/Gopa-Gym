import { memo, useEffect, useMemo, useState } from 'react';
import { api, isApiConfigured } from '../lib/api';
import { Card, Stat } from './ui';

const PRIORITY_LIMIT = 20;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const count = (v) => num(v).toLocaleString('id-ID');
const percent = (v) => {
  const n = num(v);
  return `${Math.round(n <= 1 ? n * 100 : n)}%`;
};

// Objek {nama: angka} atau array diseragamkan jadi array
const toList = (v) => {
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') return Object.entries(v).map(([label, value]) => ({ label, value }));
  return [];
};

const fmtUpdated = (iso) =>
  iso
    ? new Date(iso).toLocaleString('id-ID', {
        timeZone: 'Asia/Makassar',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

// Dihitung sekali per payload, bukan tiap render
const buildView = (payload) => {
  const tren = toList(payload.tren_bulanan).map((item) => ({
    label: item.bulan ?? item.label ?? item.month ?? '-',
    baru: num(item.member_baru ?? item.baru ?? item.new_members),
    perpanjang: num(item.perpanjang ?? item.perpanjangan ?? item.renewals),
  }));
  const wilayah = toList(payload.demografi_wilayah).map((item) => ({
    label: item.wilayah ?? item.nama ?? item.label ?? '-',
    value: num(item.jumlah ?? item.count ?? item.value),
  }));
  const pola = toList(payload.pola_mingguan_bayar).map((item) => ({
    label: item.hari ?? item.label ?? '-',
    value: num(item.jumlah ?? item.count ?? item.value),
  }));
  const prioritas = toList(payload.prioritas_follow_up_member)
    .slice(0, PRIORITY_LIMIT)
    .map((item) => ({
      nama: item.nama ?? item.name ?? '-',
      peluang: item.peluang_perpanjang ?? item.peluang ?? 0,
      segmen: item.segmen ?? item.label_segmen ?? '-',
    }));

  return {
    kpi: payload.kpi_ringkasan ?? {},
    prediksi: payload.prediksi_bulan_berikutnya ?? {},
    tren,
    trenMax: Math.max(1, ...tren.flatMap((t) => [t.baru, t.perpanjang])),
    wilayah,
    wilayahMax: Math.max(1, ...wilayah.map((w) => w.value)),
    pola,
    polaMax: Math.max(1, ...pola.map((p) => p.value)),
    prioritas,
  };
};

const Notice = ({ className = 'text-muted', children }) => (
  <Card>
    <p className="micro">Member Analytics</p>
    <p className={`mt-4 text-sm ${className}`}>{children}</p>
  </Card>
);

const BarRow = memo(function BarRow({ label, value, max }) {
  const width = max ? Math.round((num(value) / max) * 100) : 0;
  return (
    <li className="grid grid-cols-[110px_1fr_auto] items-center gap-3 py-2 text-sm">
      <span className="truncate text-muted">{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-dim/[0.06]">
        <div className="h-full rounded-full bg-lime" style={{ width: `${width}%` }} />
      </div>
      <span className="text-right text-text">{count(value)}</span>
    </li>
  );
});

const BarList = memo(function BarList({ items, max, empty }) {
  if (!items.length) return <p className="mt-4 text-sm text-muted">{empty}</p>;
  return (
    <ul className="mt-4 divide-y divide-border">
      {items.map((item) => (
        <BarRow key={item.label} label={item.label} value={item.value} max={max} />
      ))}
    </ul>
  );
});

const Kpis = memo(function Kpis({ kpi }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Stat label="Member aktif" value={count(kpi.member_aktif)} />
      <Stat label="Member kedaluwarsa" value={count(kpi.member_kedaluwarsa)} />
      <Stat label="Total member" value={count(kpi.total_member)} />
      <Stat label="Rata-rata transaksi/bulan" value={count(kpi.rata_rata_transaksi_bulanan)} />
    </div>
  );
});

const Prediksi = memo(function Prediksi({ prediksi }) {
  return (
    <Card>
      <p className="micro">Prediksi bulan depan</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted">Estimasi total member</p>
          <p className="font-display text-3xl text-lime">{count(prediksi.estimasi_total_member ?? prediksi.total_member)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Perpanjang</p>
          <p className="font-display text-3xl">{count(prediksi.perpanjang ?? prediksi.estimasi_perpanjang)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Baru</p>
          <p className="font-display text-3xl">{count(prediksi.baru ?? prediksi.estimasi_baru)}</p>
        </div>
      </div>
    </Card>
  );
});

const Tren = memo(function Tren({ tren, max }) {
  return (
    <Card>
      <p className="micro">Tren bulanan: member baru vs perpanjang</p>
      {tren.length ? (
        <div className="mt-5 space-y-3">
          {tren.map((t) => (
            <div key={t.label}>
              <p className="mb-1 text-xs text-muted">{t.label}</p>
              <ul>
                <BarRow label="Baru" value={t.baru} max={max} />
                <BarRow label="Perpanjang" value={t.perpanjang} max={max} />
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">Belum ada data tren.</p>
      )}
    </Card>
  );
});

const Prioritas = memo(function Prioritas({ prioritas }) {
  return (
    <Card>
      <p className="micro">Prioritas follow-up member</p>
      {prioritas.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted">
                <th className="py-2 pr-4 font-semibold">Nama</th>
                <th className="py-2 pr-4 font-semibold">Peluang perpanjang</th>
                <th className="py-2 font-semibold">Segmen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {prioritas.map((p, i) => (
                <tr key={`${p.nama}-${i}`}>
                  <td className="py-3 pr-4">{p.nama}</td>
                  <td className="py-3 pr-4 text-lime">{percent(p.peluang)}</td>
                  <td className="py-3">{p.segmen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">Belum ada daftar follow-up.</p>
      )}
    </Card>
  );
});

export default function MemberAnalytics() {
  const configured = isApiConfigured();
  const [state, setState] = useState({ loading: configured, error: '', result: null });

  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    api.analytics
      .dashboard({ signal: controller.signal })
      .then((result) => setState({ loading: false, error: '', result }))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setState({ loading: false, error: err.message || 'Gagal memuat data analisis.', result: null });
      });
    return () => controller.abort();
  }, [configured]);

  const payload = useMemo(() => state.result?.payload ?? {}, [state.result]);
  const view = useMemo(() => buildView(payload), [payload]);
  const updated = useMemo(() => fmtUpdated(state.result?.updatedAt), [state.result]);

  if (!configured) return <Notice>Butuh koneksi backend (VITE_API_URL) untuk menampilkan data analisis.</Notice>;
  if (state.loading) return <Notice>Memuat data analisis...</Notice>;
  if (state.error) return <Notice className="text-red-400">{state.error}</Notice>;
  if (!Object.keys(payload).length) return <Notice>Belum ada data analisis dari tim Data Science.</Notice>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="micro">Member Analytics</p>
        {updated && <p className="text-xs text-muted">Diperbarui {updated} WITA</p>}
      </div>

      <Kpis kpi={view.kpi} />
      <Prediksi prediksi={view.prediksi} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Tren tren={view.tren} max={view.trenMax} />
        <Card>
          <p className="micro">Sebaran wilayah</p>
          <BarList items={view.wilayah} max={view.wilayahMax} empty="Belum ada data wilayah." />
        </Card>
      </div>

      <Card>
        <p className="micro">Pola bayar mingguan</p>
        <BarList items={view.pola} max={view.polaMax} empty="Belum ada data pola bayar." />
      </Card>

      <Prioritas prioritas={view.prioritas} />
    </div>
  );
}
