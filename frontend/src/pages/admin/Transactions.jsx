import { useState } from 'react';
import { useStore } from '../../lib/store';
import { isApiConfigured } from '../../lib/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, downloadCsv, fmtDate, fmtRp, today } from '../../lib/utils';
import { Button, Card, Field, Notice, SaveButton, Select, TD, TH, inputCls, useSaveState } from '../../components/ui';

const EMPTY = { amount: '', method: 'cash', date: today(), note: '' };

export default function Transactions() {
  const { data, addTransaction } = useStore();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const save = useSaveState();

  const validate = () => {
    const e = {};
    if (!form.note.trim()) e.note = 'Keterangan wajib diisi.';
    if (form.amount === '') e.amount = 'Nominal wajib diisi.';
    else if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0)
      e.amount = 'Nominal harus lebih dari 0.';
    if (!form.date) e.date = 'Tanggal wajib diisi.';
    return e;
  };

  const submit = (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setSaved(false);
    if (Object.keys(e).length) return;
    save.begin();
    addTransaction({
      memberId: null,
      amount: Number(form.amount),
      method: form.method,
      paidAt: form.date,
      note: form.note.trim(),
    });
    setForm(EMPTY);
    setSaved(true);
    save.succeed();
  };

  const memberName = (id) => (id == null ? 'Umum' : data.members.find((m) => m.id === id)?.fullName ?? '-');
  const rows = [...data.transactions].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const total = rows.reduce((s, x) => s + x.amount, 0);

  const exportTransactions = () => {
    const header = ['Tanggal', 'Anggota', 'Catatan', 'Metode', 'Nominal'];
    const body = rows.map((t) => [t.paidAt, memberName(t.memberId), t.note || '', PAYMENT_METHOD_LABEL[t.method], t.amount]);
    downloadCsv(`transaksi-${today()}.csv`, [header, ...body]);
  };

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <p className="micro">Pemasukan lain</p>
          <p className="mt-2 text-xs text-muted">
            Pembayaran membership sudah dicatat otomatis dari halaman Members. Form ini hanya untuk pemasukan di luar membership.
          </p>
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <Field label="Keterangan" error={errors.note}>
              <input
                className={inputCls}
                placeholder="Contoh: minuman, pass harian"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </Field>
            <Field label="Nominal (Rp)" error={errors.amount}>
              <input type="number" min="0" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Metode">
                <Select
                  value={form.method}
                  onChange={(v) => setForm({ ...form, method: v })}
                  options={PAYMENT_METHODS}
                />
              </Field>
              <Field label="Tanggal" error={errors.date}>
                <input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </Field>
            </div>
            {isApiConfigured() && (
              <Notice ok={false}>Mode server belum menyimpan pemasukan lain. Data hanya tersimpan di browser ini.</Notice>
            )}
            {saved && <p className="text-sm text-lime">Pemasukan berhasil dicatat.</p>}
            <SaveButton state={save.state} label="Simpan pemasukan" className="w-full" />
          </form>
        </Card>

        <Card className="overflow-hidden p-0 lg:col-span-3">
          <div className="flex items-center justify-between gap-4 px-6 pt-6">
            <p className="micro">Riwayat pembayaran</p>
            <div className="flex items-center gap-4">
              <p className="text-sm text-muted">
                Total: <span className="font-semibold text-lime">{fmtRp(total)}</span>
              </p>
              <Button variant="secondary" className="h-9 px-4 text-xs" onClick={exportTransactions}>
                Ekspor CSV
              </Button>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={TH}>Tanggal</th>
                  <th className={TH}>Anggota</th>
                  <th className={TH}>Catatan</th>
                  <th className={TH}>Metode</th>
                  <th className={`${TH} text-right`}>Nominal</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td className={`${TD} text-muted`} colSpan={5}>
                      Belum ada transaksi.
                    </td>
                  </tr>
                )}
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-border">
                    <td className={TD}>{fmtDate(t.paidAt)}</td>
                    <td className={TD}>{memberName(t.memberId)}</td>
                    <td className={`${TD} text-muted`}>{t.note || '-'}</td>
                    <td className={TD}>{PAYMENT_METHOD_LABEL[t.method]}</td>
                    <td className={`${TD} text-right font-semibold`}>{fmtRp(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
