import { useState } from 'react';
import { useStore } from '../../lib/store';
import { fmtDate } from '../../lib/utils';
import { Avatar, Card, Select, TD, TH, inputCls } from '../../components/ui';

export default function Attendance() {
  const { data } = useStore();
  const [date, setDate] = useState('');
  const [memberId, setMemberId] = useState('');

  const rows = data.attendance
    .filter((a) => (!date || a.date === date) && (!memberId || a.memberId === Number(memberId)))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const memberOf = (id) => data.members.find((m) => m.id === id);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-3">
        <input type="date" className={`${inputCls} w-auto`} value={date} onChange={(e) => setDate(e.target.value)} />
        <Select
          className="w-auto"
          value={memberId}
          onChange={(v) => setMemberId(v)}
          options={[
            { value: '', label: 'Semua anggota' },
            ...data.members.map((m) => ({ value: String(m.id), label: m.fullName })),
          ]}
        />
        {(date || memberId) && (
          <button
            className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-lime"
            onClick={() => {
              setDate('');
              setMemberId('');
            }}
          >
            Reset filter
          </button>
        )}
      </div>

      <Card className="overflow-hidden p-0">
        {rows.length === 0 && <p className="px-6 py-5 text-sm text-muted">Tidak ada data kehadiran.</p>}
        <ul className="divide-y divide-border md:hidden">
          {rows.map((a) => {
            const m = memberOf(a.memberId);
            return (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3.5">
                <Avatar name={m?.fullName ?? '?'} photo={m?.photoUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{m?.fullName ?? '-'}</p>
                  <p className="mt-1 text-xs text-muted">
                    {m?.memberCode ?? '-'} · {fmtDate(a.date)}, {a.time.slice(0, 5)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full">
            <thead>
              <tr>
                <th className={TH}>Tanggal</th>
                <th className={TH}>Waktu</th>
                <th className={TH}>Anggota</th>
                <th className={TH}>Kode</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={4}>
                    Tidak ada data kehadiran.
                  </td>
                </tr>
              )}
              {rows.map((a) => {
                const m = memberOf(a.memberId);
                return (
                  <tr key={a.id} className="border-t border-border">
                    <td className={TD}>{fmtDate(a.date)}</td>
                    <td className={TD}>{a.time.slice(0, 5)}</td>
                    <td className={TD}>
                      <div className="flex items-center gap-3">
                        <Avatar name={m?.fullName ?? '?'} photo={m?.photoUrl} />
                        {m?.fullName ?? '-'}
                      </div>
                    </td>
                    <td className={`${TD} text-muted`}>{m?.memberCode ?? '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
