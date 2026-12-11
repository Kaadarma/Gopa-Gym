import { useStore } from '../../lib/store';
import { fmtRp, isMemberActive, today } from '../../lib/utils';
import { Card, Stat } from '../../components/ui';

export default function Analytics() {
  const { data } = useStore();
  const t = today();
  const members = data.members.filter(isMemberActive);

  const statusCount = { active: 0, expired: 0, none: 0 };
  members.forEach((m) => {
    const list = data.memberships.filter((x) => x.memberId === m.id);
    if (!list.length) statusCount.none++;
    else if (list.some((x) => x.endDate >= t)) statusCount.active++;
    else statusCount.expired++;
  });
  const totalMembers = members.length || 1;

  const pkgSales = data.packages
    .map((p) => ({ name: p.name, count: data.memberships.filter((x) => x.packageId === p.id).length }))
    .sort((a, b) => b.count - a.count);

  const withAny = members.filter((m) => data.memberships.some((x) => x.memberId === m.id)).length;
  const renewed = members.filter((m) => data.memberships.filter((x) => x.memberId === m.id).length > 1).length;
  const renewalRate = withAny ? Math.round((renewed / withAny) * 100) : 0;

  const revenueThisYear = data.transactions
    .filter((x) => x.paidAt.startsWith(String(new Date().getFullYear())))
    .reduce((s, x) => s + x.amount, 0);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Pendapatan tahun ini" value={fmtRp(revenueThisYear)} />
        <Stat label="Tingkat perpanjangan" value={`${renewalRate}%`} hint={`${renewed} dari ${withAny} anggota`} />
        <Stat label="Membership aktif" value={statusCount.active} hint={`${Math.round((statusCount.active / totalMembers) * 100)}% dari anggota`} />
      </div>

      <div className="mt-4">
        <Card>
          <p className="micro">Paket terlaris</p>
          <ul className="mt-5 divide-y divide-border">
            {pkgSales.map((p) => (
              <li key={p.name} className="flex justify-between py-3 text-sm">
                <span>{p.name}</span>
                <span className="text-lime">{p.count} transaksi</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <p className="mt-6 text-xs text-muted">
        Prediksi pendapatan dengan Machine Learning dan data dari API Data Science belum terhubung ke halaman ini.
      </p>
    </>
  );
}