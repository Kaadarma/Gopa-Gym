import { useCallback, useEffect, useState } from 'react';
import { api, isApiConfigured } from '../lib/api';
import { SAMPLE_ANALYTICS } from '../lib/analyticsSample';
import { fmtDate } from '../lib/utils';
import { Avatar, Button, Card, Notice, TD, TH } from './ui';

// Tampilan hasil tim Data Science (tabel dashboard_analytics, id = 1).
// Nama field mengikuti members-analytics/json_contract.json.

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const nf = new Intl.NumberFormat('id-ID');
const num = (n, digits = 0) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('id-ID', { maximumFractionDigits: digits }) : '-');

const monthLong = (ym) => {
  const [y, m] = String(ym || '').split('-');
  return MONTHS[Number(m) - 1] ? `${MONTHS[Number(m) - 1]} ${y}` : '-';
};
const monthShort = (ym) => {
  const [y, m] = String(ym || '').split('-');
  return MONTHS[Number(m) - 1] ? `${MONTHS[Number(m) - 1].slice(0, 3)} ${y.slice(2)}` : '-';
};
const updatedLabel = (iso) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return null;
  return `${d.toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Makassar' })} WITA`;
};

// Payload kosong ({}) terjadi sebelum ada transaksi atau sebelum layanan ML pertama kali jalan.
const isEmptyPayload = (p) => !p || typeof p !== 'object' || !p.kpi_ringkasan;

const list = (v) => (Array.isArray(v) ? v : []);

function useMemberAnalytics() {
  const [state, setState] = useState({ status: 'loading', payload: null, updatedAt: null, error: '', isSample: false });

  const load = useCallback((signal) => {
    // Tanpa backend (mode data lokal) tampilkan data contoh dan beri label.
    if (!isApiConfigured()) {
      setState({ status: 'ready', payload: SAMPLE_ANALYTICS, updatedAt: SAMPLE_ANALYTICS.metadata.generated_at, error: '', isSample: true });
      return;
    }
    setState((s) => ({ ...s, status: 'loading', error: '' }));
    api.analytics
      .dashboard({ signal })
      .then((data) => {
        const payload = data?.payload ?? null;
        setState({
          status: isEmptyPayload(payload) ? 'empty' : 'ready',
          payload,
          updatedAt: data?.updatedAt ?? payload?.metadata?.generated_at ?? null,
          error: '',
          isSample: false,
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setState({ status: 'error', payload: null, updatedAt: null, error: err?.message || 'Data analitik gagal dimuat.', isSample: false });
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return { ...state, reload: () => load() };
}

function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-xl bg-chip ${className}`} />;
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat data analitik">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[120px]" />
        ))}
      </div>
      <Skeleton className="h-[220px]" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[300px]" />
        <Skeleton className="h-[300px]" />
      </div>
      <Skeleton className="h-[360px]" />
    </div>
  );
}

function KpiCard({ label, value, hint, dot }) {
  return (
    <Card>
      <p className="micro flex items-center gap-2">
        {dot && <span className={`h-[7px] w-[7px] rounded-full ${dot}`} />}
        {label}
      </p>
      <p className="mt-3 break-words font-display text-4xl leading-none text-text">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

function PredictionCard({ data }) {
  const [showModel, setShowModel] = useState(false);
  const total = Number(data.prediksi_total_member) || 0;
  const renew = Number(data.estimasi_member_perpanjang) || 0;
  const fresh = Number(data.estimasi_member_baru) || 0;
  const split = renew + fresh || 1;
  const model = data.evaluasi_model;

  return (
    <div className="rounded-2xl bg-lime p-6 text-ink sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="micro !text-ink/60">Prediksi {monthLong(data.target_bulan)}</p>
        {model && (
          <button
            type="button"
            onClick={() => setShowModel((v) => !v)}
            aria-expanded={showModel}
            className="rounded-full border border-ink/25 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider transition hover:bg-ink/10"
          >
            {showModel ? 'Tutup detail model' : 'Detail model'}
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <p className="font-display text-[64px] leading-none">{nf.format(total)}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider">Estimasi total member</p>
        </div>
        <div>
          <p className="font-display text-[44px] leading-none">{num(data.prediksi_tingkat_perpanjangan_persen, 1)}%</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider">Tingkat perpanjangan</p>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex h-3 overflow-hidden rounded-full bg-ink/15" role="img" aria-label={`${renew} perpanjang dan ${fresh} baru`}>
          <div className="h-full bg-ink" style={{ width: `${(renew / split) * 100}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs font-semibold">
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-ink" />
            Perpanjang {nf.format(renew)}
          </span>
          <span>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-ink/25" />
            Member baru {nf.format(fresh)}
          </span>
        </div>
      </div>

      {showModel && model && (
        <dl className="mt-6 grid gap-x-6 gap-y-3 border-t border-ink/15 pt-5 text-xs sm:grid-cols-2">
          <div>
            <dt className="font-semibold uppercase tracking-wider text-ink/60">Prakiraan jumlah member</dt>
            <dd className="mt-1">{model.model_forecast}</dd>
            <dd className="text-ink/70">
              MAE {num(model.mae_forecast, 2)} · RMSE {num(model.rmse_forecast, 2)}
            </dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wider text-ink/60">Peluang perpanjang</dt>
            <dd className="mt-1">{model.model_renewal}</dd>
            <dd className="text-ink/70">
              ROC AUC {num(model.roc_auc_renewal, 3)} · F1 {num(model.f1_score_renewal, 3)}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}

// Grafik batang bertumpuk: member baru di atas, perpanjang di bawah.
function TrendChart({ rows }) {
  const [active, setActive] = useState(null);
  const W = 760;
  const H = 250;
  const pad = { top: 12, right: 8, bottom: 32, left: 38 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const totals = rows.map((r) => (Number(r.member_baru) || 0) + (Number(r.member_perpanjang) || 0));
  const step = Math.max(10, Math.ceil(Math.max(...totals, 1) / 4 / 10) * 10);
  const maxY = step * 4;
  const band = innerW / rows.length;
  const barW = Math.min(52, band * 0.6);
  const y = (v) => pad.top + innerH - (v / maxY) * innerH;
  const current = active !== null ? rows[active] : null;

  return (
    <div>
      <div className="overflow-x-auto">
      <div className="relative mx-auto min-w-[560px] max-w-[900px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Grafik tren member baru dan perpanjang per bulan">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={pad.left} x2={W - pad.right} y1={y(i * step)} y2={y(i * step)} stroke="var(--hairline)" strokeWidth="1" />
            <text x={pad.left - 8} y={y(i * step) + 4} textAnchor="end" fontSize="12" fill="rgb(var(--muted))">
              {i * step}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const renew = Number(r.member_perpanjang) || 0;
          const fresh = Number(r.member_baru) || 0;
          const x = pad.left + band * i + (band - barW) / 2;
          return (
            <g key={r.bulan}>
              <rect x={x} y={y(renew)} width={barW} height={Math.max(0, innerH - (y(renew) - pad.top))} rx="2" fill="rgb(var(--lime))" opacity={active === null || active === i ? 1 : 0.45} />
              <rect x={x} y={y(renew + fresh)} width={barW} height={Math.max(0, y(renew) - y(renew + fresh))} rx="2" fill="rgb(var(--mix-2))" opacity={active === null || active === i ? 1 : 0.45} />
              <text x={x + barW / 2} y={H - 10} textAnchor="middle" fontSize="12" fill="rgb(var(--muted))">
                {monthShort(r.bulan)}
              </text>
              <rect
                x={pad.left + band * i}
                y={pad.top}
                width={band}
                height={innerH + pad.bottom}
                fill="transparent"
                tabIndex={0}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive((a) => (a === i ? null : i))}
              >
                <title>{`${monthLong(r.bulan)}: ${fresh} baru, ${renew} perpanjang, ${num(r.tingkat_perpanjangan_persen, 1)}% perpanjangan`}</title>
              </rect>
            </g>
          );
        })}
      </svg>

      {current && (
        <div
          className="pointer-events-none absolute top-1 z-10 w-44 rounded-xl border border-line bg-secondary p-3 text-xs shadow-xl shadow-black/30"
          style={{ left: `clamp(0%, calc(${((pad.left + band * active + band / 2) / W) * 100}% - 88px), calc(100% - 176px))` }}
        >
          <p className="font-semibold text-text">{monthLong(current.bulan)}</p>
          <p className="mt-1 text-muted">Member baru: <span className="text-text">{num(current.member_baru)}</span></p>
          <p className="text-muted">Perpanjang: <span className="text-text">{num(current.member_perpanjang)}</span></p>
          <p className="text-muted">Tingkat perpanjangan: <span className="text-lime">{num(current.tingkat_perpanjangan_persen, 1)}%</span></p>
        </div>
      )}
      </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-5 text-xs text-muted">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-lime" />Perpanjang</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-mix2" />Member baru</span>
      </div>
    </div>
  );
}

function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-full border border-line bg-secondary p-0.5" role="group">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${value === o.key ? 'bg-lime text-ink' : 'text-muted hover:text-text'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function RegionChart({ rows }) {
  const [metric, setMetric] = useState('jumlah_member_unik');
  const top = [...rows].sort((a, b) => (Number(b[metric]) || 0) - (Number(a[metric]) || 0)).slice(0, 12);
  const max = Math.max(...top.map((r) => Number(r[metric]) || 0), 1);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="micro">Sebaran wilayah</p>
        <Segmented
          value={metric}
          onChange={setMetric}
          options={[
            { key: 'jumlah_member_unik', label: 'Member unik' },
            { key: 'jumlah_transaksi', label: 'Transaksi' },
          ]}
        />
      </div>
      <ul className="mt-5 space-y-2.5">
        {top.map((r) => {
          const v = Number(r[metric]) || 0;
          return (
            <li key={r.desa} className="grid grid-cols-[92px_1fr_36px] items-center gap-3 text-xs">
              <span className="truncate text-muted" title={r.desa}>{r.desa}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-chip">
                <span className="block h-full rounded-full bg-lime" style={{ width: `${(v / max) * 100}%` }} />
              </span>
              <span className="text-right font-semibold text-text">{nf.format(v)}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function WeeklyPattern({ rows }) {
  const total = rows.reduce((s, r) => s + (Number(r.jumlah_transaksi) || 0), 0) || 1;
  const max = Math.max(...rows.map((r) => Number(r.jumlah_transaksi) || 0), 1);

  return (
    <Card>
      <p className="micro">Pola bayar per minggu dalam bulan</p>
      <div className="mt-5 flex h-[170px] items-end gap-4">
        {rows.map((r) => {
          const v = Number(r.jumlah_transaksi) || 0;
          return (
            <div key={r.periode} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span className="text-xs font-semibold text-text">{nf.format(v)}</span>
              <div className="w-full rounded-t-lg bg-lime" style={{ height: `${Math.max(4, (v / max) * 100)}%` }} title={`${r.periode}: ${v} transaksi (${Math.round((v / total) * 100)}%)`} />
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4">
        {rows.map((r) => {
          const [title, ...rest] = String(r.periode).split(' (');
          return (
            <div key={r.periode} className="flex-1 text-center text-[11px] leading-tight text-muted">
              <p className="font-semibold text-text">{title}</p>
              <p>{rest.length ? `(${rest.join(' (')}` : ''}</p>
              <p className="mt-0.5 text-lime">{Math.round(((Number(r.jumlah_transaksi) || 0) / total) * 100)}%</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const SEGMENT_STYLE = {
  Loyalist: 'bg-lime/10 text-lime',
  Potensial: 'bg-pending/15 text-pending',
  Berisiko: 'bg-danger/10 text-danger',
};
const segmentKey = (s) => Object.keys(SEGMENT_STYLE).find((k) => String(s).startsWith(k));

function SegmentBadge({ segmen }) {
  const cls = SEGMENT_STYLE[segmentKey(segmen)] ?? 'bg-chip text-muted';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${cls}`}>{segmen || '-'}</span>;
}

function FollowUpTable({ rows }) {
  const [filter, setFilter] = useState('all');
  const counts = { all: rows.length };
  Object.keys(SEGMENT_STYLE).forEach((k) => {
    counts[k] = rows.filter((r) => segmentKey(r.segmen) === k).length;
  });
  const shown = filter === 'all' ? rows : rows.filter((r) => segmentKey(r.segmen) === filter);

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6">
        <div>
          <p className="micro">Prioritas follow-up member</p>
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: `Semua ${counts.all}` },
            { key: 'Loyalist', label: `Loyalist ${counts.Loyalist}` },
            { key: 'Potensial', label: `Potensial ${counts.Potensial}` },
            { key: 'Berisiko', label: `Berisiko ${counts.Berisiko}` },
          ]}
        />
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr>
              <th className={TH}>Nama</th>
              <th className={TH}>Desa</th>
              <th className={TH}>Riwayat bayar</th>
              <th className={TH}>Terakhir bayar</th>
              <th className={TH}>Peluang perpanjang</th>
              <th className={TH}>Segmen</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td className={`${TD} text-muted`} colSpan={6}>Tidak ada member pada segmen ini.</td>
              </tr>
            )}
            {shown.map((r, i) => {
              const p = Math.max(0, Math.min(100, Number(r.probabilitas_perpanjang_persen) || 0));
              return (
                <tr key={`${r.nama}-${i}`} className="border-t border-border">
                  <td className={TD}>
                    <div className="flex items-center gap-3">
                      <Avatar name={r.nama || '?'} />
                      <span className="whitespace-nowrap font-medium">{r.nama}</span>
                    </div>
                  </td>
                  <td className={`${TD} text-muted`}>{r.alamat || '-'}</td>
                  <td className={TD}>{num(r.total_perpanjang)}x</td>
                  <td className={`${TD} text-muted`}>{fmtDate(r.terakhir_bayar)}</td>
                  <td className={TD}>
                    <div className="flex items-center gap-3">
                      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-chip">
                        <span className="block h-full rounded-full bg-lime" style={{ width: `${p}%` }} />
                      </span>
                      <span className="w-12 text-xs font-semibold">{num(p, 1)}%</span>
                    </div>
                  </td>
                  <td className={TD}><SegmentBadge segmen={r.segmen} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function MemberAnalyticsPanel({ className = 'mt-10' }) {
  const { status, payload, updatedAt, error, isSample, reload } = useMemberAnalytics();
  const updated = updatedLabel(updatedAt);

  return (
    <section className={className} aria-labelledby="member-analytics-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="member-analytics-title" className="font-condensed text-[24px] font-bold leading-[29px] text-text">Analitik Member</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isSample && (
            <span className="rounded-full bg-pending/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-pending">Data contoh</span>
          )}
          {updated && <p className="text-[11px] text-faint">Terakhir diperbarui: {updated}</p>}
          {status !== 'loading' && !isSample && (
            <Button variant="secondary" size="sm" onClick={reload}>Muat ulang</Button>
          )}
        </div>
      </div>

      {status === 'loading' && <LoadingState />}

      {status === 'error' && (
        <div className="space-y-3">
          <Notice ok={false}>{error}</Notice>
          <Button variant="secondary" size="sm" onClick={reload}>Coba lagi</Button>
        </div>
      )}

      {status === 'empty' && (
        <Card>
          <p className="font-display text-2xl uppercase text-text">Belum ada data</p>
          <p className="mt-2 text-sm text-muted">Data analitik belum tersedia, menunggu transaksi pertama.</p>
        </Card>
      )}

      {status === 'ready' && payload && <Dashboard payload={payload} />}
    </section>
  );
}

function Dashboard({ payload }) {
  const kpi = payload.kpi_ringkasan ?? {};
  const trend = list(payload.tren_bulanan);
  const regions = list(payload.demografi_wilayah);
  const weekly = list(payload.pola_mingguan_bayar);
  const follow = list(payload.prioritas_follow_up_member);
  const prediction = payload.prediksi_bulan_berikutnya;
  const unique = Number(kpi.total_member_unik) || 0;
  const activeShare = unique ? Math.round(((Number(kpi.member_aktif_saat_ini) || 0) / unique) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Member aktif" dot="bg-lime" value={num(kpi.member_aktif_saat_ini)} hint={`${activeShare}% dari total member`} />
        <KpiCard label="Member kedaluwarsa" dot="bg-danger" value={num(kpi.member_kedaluwarsa)} hint="Membership sudah habis" />
        <KpiCard label="Total member unik" value={num(kpi.total_member_unik)} hint={`${num(kpi.total_transaksi_valid)} transaksi valid`} />
        <KpiCard label="Rata-rata transaksi / bulan" value={num(kpi.rata_rata_transaksi_bulanan, 1)} hint="Pembayaran per bulan" />
      </div>

      {prediction && <PredictionCard data={prediction} />}

      {trend.length > 0 && (
        <Card>
          <p className="micro">Tren bulanan: member baru vs perpanjang</p>
          <div className="mt-4">
            <TrendChart rows={trend} />
          </div>
        </Card>
      )}

      {(regions.length > 0 || weekly.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {regions.length > 0 && <RegionChart rows={regions} />}
          {weekly.length > 0 && <WeeklyPattern rows={weekly} />}
        </div>
      )}

      {follow.length > 0 && <FollowUpTable rows={follow} />}
    </div>
  );
}
