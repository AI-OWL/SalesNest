'use client';

import dynamic from 'next/dynamic';
import { Card, Page, Skeleton } from '@/features/admin-portal/ui';

const loading = () => <Page title=""><Card><Skeleton rows={6} /></Card></Page>;
const coaching = () => import('./CoachingPages');
const deals = () => import('./DealPages');
const review = () => import('./ReviewPages');
const connect = () => import('./ConnectPages');

const VIEWS: Record<string, React.ComponentType> = {
  overview: dynamic(() => coaching().then((m) => m.OverviewPage), { loading }),
  calls: dynamic(() => coaching().then((m) => m.CallsPage), { loading }),
  practice: dynamic(() => coaching().then((m) => m.PracticePage), { loading }),
  meetings: dynamic(() => coaching().then((m) => m.MeetingsPage), { loading }),
  deals: dynamic(() => deals().then((m) => m.DealsPage), { loading }),
  'review-queue': dynamic(() => review().then((m) => m.ReviewPage), { loading }),
  collateral: dynamic(() => review().then((m) => m.CollateralPage), { loading }),
  integrations: dynamic(() => connect().then((m) => m.ConnectionsPage), { loading }),
  mcp: dynamic(() => connect().then((m) => m.McpPage), { loading }),
  hiring: dynamic(() => import('./HiringPage').then((m) => m.HiringPage), { loading }),
};
const Outbox = dynamic(() => review().then((m) => m.Outbox), { ssr: false });
const Deal = dynamic(() => deals().then((m) => m.DealPage), { loading });

export function RevenueView({ view, id }: { view: string; id?: string }) {
  const View = VIEWS[view];
  return <>{id ? <Deal id={id} /> : <View />}{id || view === 'deals' || view === 'review-queue' ? <Outbox /> : null}</>;
}
