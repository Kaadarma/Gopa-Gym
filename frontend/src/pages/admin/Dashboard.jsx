import { Link } from 'react-router-dom';
import { useStore } from '../../lib/store';
import { addDays, currentMembership, fmtRp, initials, isMemberActive, statusOf, today } from '../../lib/utils';
import { IconTrend } from '../../components/icons';

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MIX_COLORS = ['rgb(var(--lime))', 'rgb(var(--mix-2))', 'rgb(var(--mix-3))'];

const STATUS = {
  active: ['Aktif', 'bg-lime/[0.078] text-lime', 'bg-lime'],
  pending: ['Menunggu', 'bg-pending/[0.078] text-pending', 'bg-pending'],
  expired: ['Kedaluwarsa', 'bg-dim/[0.04] text-faint', 'bg-faint'],
  none: ['Belum ada', 'bg-dim/[0.04] text-faint', 'bg-faint'],
};

const pctChange = (now, before) => (before ? ((now - before) / before) * 100 : now ? 100 : 0);
const fmtDelta = (n) => `${n >= 0 ? '+' : ''}${(Number.isFinite(n) ? n : 0).toFixed(1)}%`;

function Panel({ className = '', children }) {
  return (
    <section className={`relative rounded-[14px] border border-hairline bg-secondary ${className}`}>{children}</section>
  );
}

function Label({ children, className = '' }) {
  return (
    <p
      className={`text-[9.5px] font-semibold uppercase leading-[11px] tracking-[1.2px] text-faint ${className}`}
    >
      {children}
    </p>
  );
}

function Kpi({ label, value, valueSize = 34, delta, note }) {
  return (
    <Panel className="h-[128px]">
      <div className="px-5 pt-4">
        <Label>{label}</Label>
        <p
          className="mt-2 truncate pr-10 font-display leading-none text-text"
          style={{ fontSize: valueSize }}
        >
          {value}
        </p>
      </div>
      <IconTrend className="absolute right-3.5 top-6 text-lime" />
      {delta && (
        <div className="absolute bottom-5 left-5 flex items-center gap-5">
          <span className="flex h-5 items-center rounded-full bg-lime/[0.078] px-2 text-[9px] font-semibold leading-none text-lime">
            {delta}
          </span>
          <span className="text-[9px] leading-none text-faint">{note}</span>
        </div>
      )}
    </Panel>
  );
}

function StatusPill({ status }) {
  const [label, cls, dot] = STATUS[status] || STATUS.none;
  return (
    <span
      className={`inline-flex h-5 w-fit items-center gap-[5px] rounded-full px-[10px] text-[8.5px] font-semibold leading-none ${cls}`}
    >
      <span className={`h-[5px] w-[5px] rounded-full ${dot}`} />
      {label}
    </span>
  );
}

export default function AdminDashboard() {
  const { data } = useStore();
  const t = today();
  const month = t.slice(0, 7);
  const prevEnd = addDays(`${month}-01`, -1);
  const prevMonth = prevEnd.slice(0, 7);

  // Anggota nonaktif tidak dihitung di statistik anggota. Pendapatan tetap dari semua transaksi.
  const members = data.members.filter(isMemberActive);
  const memberIds = new Set(members.map((m) => m.id));

  const current = new Map(
    members.map((m) => [m.id, currentMembership(data.memberships, m.id)]),
  );
  const statuses = members.map((m) => statusOf(data.memberships, m.id));
  const count = (s) => statuses.filter((x) => x === s).length;
  const total = members.length;
  const active = count('active');

  const checkinsByDate = new Map();
  for (const a of data.attendance) checkinsByDate.set(a.date, (checkinsByDate.get(a.date) || 0) + 1);
  const checkinsOn = (date) => checkinsByDate.get(date) || 0;

  const revenueMonth = data.transactions
    .filter((x) => x.paidAt.startsWith(month))
    .reduce((sum, x) => sum + x.amount, 0);
  const revenuePrev = data.transactions
    .filter((x) => x.paidAt.startsWith(prevMonth))
    .reduce((sum, x) => sum + x.amount, 0);

  const newThis = members.filter((m) => m.joinedAt?.startsWith(month)).length;
  const newPrev = members.filter((m) => m.joinedAt?.startsWith(prevMonth)).length;
  const activeThen = new Set(
    data.memberships
      .filter((m) => memberIds.has(m.memberId) && m.startDate <= prevEnd && m.endDate >= prevEnd)
      .map((m) => m.memberId),
  ).size;

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(t, i - 6);
    return { date, label: WEEKDAYS[new Date(`${date}T00:00:00`).getDay()], count: checkinsOn(date) };
  });
  const weekTotal = week.reduce((s, d) => s + d.count, 0);
  const weekPrev = Array.from({ length: 7 }, (_, i) => checkinsOn(addDays(t, i - 13))).reduce(
    (s, n) => s + n,
    0,
  );
  const peak = Math.max(0, ...week.map((d) => d.count));
  const barHeight = (n) => (n > 0 ? Math.max(6, (n / Math.max(1, peak)) * 118) : 0);

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - (5 - i), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const value = data.transactions.filter((x) => x.paidAt.startsWith(key)).reduce((s, x) => s + x.amount, 0);
    return { key, label: d.toLocaleDateString('id-ID', { month: 'short' }), value };
  });
  const maxRevenue = Math.max(1, ...months.map((m) => m.value));

  const recent = [...data.attendance]
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    .slice(0, 5);

  const planOf = (memberId) => {
    const pkgId = current.get(memberId)?.packageId;
    return data.packages.find((p) => p.id === pkgId)?.name ?? '—';
  };

  const statusSegments = [
    { label: 'Aktif', count: count('active'), color: MIX_COLORS[0] },
    { label: 'Kedaluwarsa', count: count('expired'), color: MIX_COLORS[1] },
    { label: 'Belum punya membership', count: count('none'), color: MIX_COLORS[2] },
  ];
  let donutAt = 0;
  const donut = statusSegments
    .map((s) => {
      const from = donutAt;
      donutAt += total ? (s.count / total) * 100 : 0;
      return `${s.color} ${from}% ${donutAt}%`;
    })
    .join(', ');

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Total anggota"
          value={total.toLocaleString('en-US')}
          delta={fmtDelta(pctChange(newThis, newPrev))}
          note="vs bulan lalu"
        />
        <Kpi
          label="Anggota aktif"
          value={active.toLocaleString('en-US')}
          delta={fmtDelta(pctChange(active, activeThen))}
          note="dari total"
        />
        <Kpi
          label="Check-in hari ini"
          value={checkinsOn(t).toLocaleString('en-US')}
          delta={fmtDelta(pctChange(checkinsOn(t), checkinsOn(addDays(t, -1))))}
          note="sejak 00:00"
        />
        <Kpi
          label="Pendapatan bulan ini"
          value={fmtRp(revenueMonth)}
          valueSize={30}
          delta={fmtDelta(pctChange(revenueMonth, revenuePrev))}
          note="vs bulan lalu"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.926fr)_minmax(0,1fr)]">
        <Panel className="h-[300px] px-6 pt-[18px]">
          <Label>Check-in minggu ini</Label>
          <div className="mt-[6px] flex items-baseline gap-[11px]">
            <p className="font-display text-[30px] leading-[30px] text-text">
              {weekTotal.toLocaleString('en-US')}
            </p>
            <p className="text-[9px] font-semibold leading-none text-lime">
              {fmtDelta(pctChange(weekTotal, weekPrev))} vs minggu lalu
            </p>
          </div>

          <div className="absolute inset-x-6 top-[110px]">
            <div className="relative h-[140px]">
              <span className="absolute inset-x-0 top-0 h-px bg-dim/[0.06]" />
              <span className="absolute inset-x-0 top-[35px] h-px bg-dim/[0.04]" />
              <span className="absolute inset-x-0 top-[70px] h-px bg-dim/[0.04]" />
              <span className="absolute inset-x-0 top-[105px] h-px bg-dim/[0.04]" />
              <span className="absolute inset-x-0 bottom-0 h-px bg-dim/[0.12]" />
              <div className="absolute inset-0 flex items-end justify-between">
                {week.map((d) => (
                  <div key={d.date} className="flex h-full w-[46px] items-end">
                    <div
                      className={`w-[46px] rounded-md ${d.count > 0 && d.count === peak ? 'bg-lime' : 'bg-bar'}`}
                      style={{ height: barHeight(d.count) }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-2 flex justify-between">
              {week.map((d) => (
                <p
                  key={d.date}
                  className={`w-[46px] text-center text-[8.5px] leading-none tracking-[0.8px] ${
                    d.count > 0 && d.count === peak ? 'text-lime' : 'text-faint'
                  }`}
                >
                  {d.label}
                </p>
              ))}
            </div>
          </div>
        </Panel>

        <Panel className="h-[300px] px-6 pt-[18px]">
          <Label>Pendapatan 6 bulan</Label>
          <div className="absolute inset-x-6 bottom-[30px] top-[52px] flex items-end gap-3">
            {months.map((m) => (
              <div key={m.key} className="flex h-full flex-1 flex-col justify-end gap-2">
                <p className="truncate text-center text-[9px] text-muted">
                  {m.value ? Math.round(m.value / 1000).toLocaleString('id-ID') + 'rb' : ''}
                </p>
                <div
                  className={`rounded-t-md ${m.key === month ? 'bg-lime' : 'bg-bar'}`}
                  style={{ height: m.value ? Math.max(4, (m.value / maxRevenue) * 180) : 0 }}
                />
                <p className="text-center text-[9px] tracking-[0.8px] text-faint">{m.label}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.926fr)_minmax(0,1fr)]">
        <div className="overflow-x-auto">
          <Panel className="h-[300px] min-w-[676px]">
            <Label className="absolute left-6 top-[18px]">Check-in terbaru</Label>
            <Link
              to="/admin/attendance"
              className="absolute right-6 top-[18px] text-[9.5px] font-semibold leading-none text-lime"
            >
              Lihat semua&nbsp;&nbsp;→
            </Link>

            <div className="absolute inset-x-6 top-[52px] grid grid-cols-[276px_170px_120px_1fr] items-center">
              {['Anggota', 'Paket', 'Waktu', 'Status'].map((h) => (
                <p key={h} className="text-[8.5px] font-semibold uppercase leading-none tracking-[1px] text-faint">
                  {h}
                </p>
              ))}
            </div>
            <div className="absolute inset-x-6 top-[68px] h-px bg-dim/[0.06]" />

            <div className="absolute inset-x-6 top-[79px]">
              {recent.length === 0 && (
                <p className="py-6 text-[10.5px] text-faint">Belum ada check-in.</p>
              )}
              {recent.map((a) => {
                const m = data.members.find((x) => x.id === a.memberId);
                const status = m ? statusOf(data.memberships, m.id) : 'none';
                return (
                  <div
                    key={a.id}
                    className="grid h-[42px] grid-cols-[276px_170px_120px_1fr] items-center"
                  >
                    <div className="flex items-center gap-[10px] pr-4">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-chip text-[8.5px] font-semibold text-text">
                        {initials(m?.fullName ?? '?')}
                      </span>
                      <span className="truncate text-[10.5px] font-medium text-text">{m?.fullName ?? '—'}</span>
                    </div>
                    <p className="truncate pr-4 text-[10px] text-muted">{m ? planOf(m.id) : '—'}</p>
                    <p className="text-[10px] text-muted">{a.time.slice(0, 5)}</p>
                    <StatusPill status={status} />
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        <Panel className="h-[300px] px-6 pt-[18px]">
          <Label>Status membership</Label>
          <div className="mt-6 flex items-center gap-7">
            <div className="relative h-[120px] w-[120px] shrink-0 rounded-full" style={{ background: total ? `conic-gradient(${donut})` : 'rgb(var(--chip))' }}>
              <div className="absolute inset-[22px] flex flex-col items-center justify-center rounded-full bg-secondary">
                <p className="font-display text-[22px] leading-none text-text">{total.toLocaleString('en-US')}</p>
                <p className="mt-1 text-[8.5px] uppercase tracking-[1px] text-faint">anggota</p>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-[14px]">
              {statusSegments.map((s) => (
                <div key={s.label} className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                  <p className="truncate text-[11px] text-text">{s.label}</p>
                  <p className="ml-auto font-display text-[15px] leading-[15px] text-text">{s.count}</p>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
