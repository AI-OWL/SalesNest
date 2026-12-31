'use client';

import { Suspense, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { needsMigration } from '@/features/admin-portal/api';
import { Card, Page, Skeleton } from '@/features/admin-portal/ui';
import { useRev, type Catalog } from './api';
import { RevenueShell } from './shared';

const loading = () => <Page title="Integrations"><Card><Skeleton rows={6} /></Card></Page>;
const Hub = dynamic(() => import('./ConnectPages').then((m) => m.ConnectionsPage), { loading });
const OWN = ['category', 'manage', 'view'];

function Gate({ classic }: { classic: ReactNode }) {
  const path = usePathname();
  const params = useSearchParams();
  // Decided once: the classic page clears its own OAuth params while it finishes connecting.
  const [old, setOld] = useState(() => [...params.keys()].some((k) => !OWN.includes(k)));
  if (!old && params.get('view') === 'classic') setOld(true);
  const q = useRev<Catalog>(old ? null : '/integrations');
  if (old || (q.isError && !q.data && (needsMigration(q.error) || /not found/i.test(q.error.message)))) return <>{classic}</>;
  const body = q.data || q.isError ? <Hub legacy={`${path}?view=classic`} /> : loading();
  return <div className="sn-admin-theme flex min-h-full flex-col bg-[color:var(--bg)]">{path.startsWith('/admin') ? body : <RevenueShell>{body}</RevenueShell>}</div>;
}

/** The integrations hub, or the classic page for its deep links and until the migration is applied. */
export const IntegrationsGate = ({ classic }: { classic: ReactNode }) => <Suspense fallback={null}><Gate classic={classic} /></Suspense>;
