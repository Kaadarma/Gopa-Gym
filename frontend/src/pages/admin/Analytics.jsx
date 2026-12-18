import { lazy, Suspense, useState } from 'react';
import { TabPanel, Tabs } from '../../components/ui';
import BusinessIntelligence from '../../components/BusinessIntelligence'

const MemberAnalytics = lazy(() => import('../../components/MemberAnalytics'));

const TABS = [
  { key: 'bi', label: 'Business Intelligence' },
  { key: 'member', label: 'Member Analytics' },
];

export default function Analytics() {
  const [tab, setTab] = useState('bi');

  return (
    <>
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Bagian analisis" />

      <TabPanel id="bi" active={tab === 'bi'} className="mt-6">
        <BusinessIntelligence />
      </TabPanel>

      <TabPanel id="member" active={tab === 'member'} className="mt-6">
        <Suspense fallback={null}>
          <MemberAnalytics />
        </Suspense>
      </TabPanel>
    </>
  );
}