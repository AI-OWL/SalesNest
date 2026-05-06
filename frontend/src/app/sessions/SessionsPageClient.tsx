'use client';

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PageHeader } from '@/components/ui/PageHeader';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import type { SessionsPageData } from '@/lib/types/sessions';
import { SessionsMetrics } from '@/components/sessions/SessionsMetrics';
import type { SessionTabId } from '@/components/sessions/sessionFilters';

const SessionTable = dynamic(
  () => import('@/components/sessions/SessionTable').then((m) => ({ default: m.SessionTable })),
  {
    ssr: false,
    loading: () => (
      <div
        className="overflow-hidden border border-[color:var(--line2)] bg-[var(--s2)] p-4"
        style={{ borderRadius: 'var(--r-lg)' }}
        aria-busy
        aria-label="Loading session table"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="h-9 w-[min(100%,280px)] rounded-[var(--r-md)] sn-skeleton" />
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
            <div className="h-10 w-full sn-skeleton rounded-[var(--r-md)] sm:max-w-xs" />
            <div className="h-10 w-full sn-skeleton rounded-[var(--r-md)] sm:w-[188px]" />
          </div>
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-[52px] rounded-[var(--r-md)] sn-skeleton" />
          ))}
        </div>
      </div>
    ),
  },
);

export default function SessionsPageClient({
  data,
  listContext = 'sessions',
}: {
  data: SessionsPageData
  /** `/team` uses the same table with team-focused chrome. */
  listContext?: 'sessions' | 'team'
}) {
  const router = useRouter();
  const [filterTab, setFilterTab] = useState<SessionTabId>('all');
  const exportRef = useRef(() => {});

  const bindExport = useCallback((fn: () => void) => {
    exportRef.current = fn;
  }, []);

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg)]">
          <div className="sn-scrollbar-none flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[var(--bg)]">
            <PageHeader
              overline={listContext === 'team' ? 'Team' : 'Sessions'}
              title={
                listContext === 'team'
                  ? 'Team practice & coaching'
                  : 'Practice history & analysis'
              }
              description={
                listContext === 'team'
                  ? 'Who practiced, how they did, and what needs attention — scan team metrics, then open any row for AI coaching detail.'
                  : 'Which reps practiced, how they did, and what needs your attention — scan metrics, then open any row for AI coaching detail.'
              }
              backHref="/workspace"
              backLabel="Back to workspace"
              actions={
                <>
                  <button
                    type="button"
                    className="btn-ghost hidden text-[11px] font-medium sm:inline-flex"
                    onClick={() => exportRef.current()}
                  >
                    Export CSV
                  </button>
                  <button type="button" className="btn-primary text-[11px] font-semibold" onClick={() => router.push('/training')}>
                    Start session
                  </button>
                </>
              }
            />
            <div className="mx-auto w-full max-w-[1400px] space-y-4 px-7 pb-7">
              <SessionsMetrics metrics={data.metrics} onViewNeedsSessions={() => setFilterTab('needs')} />

              <button
                type="button"
                className="cursor-pointer border border-[color:var(--line2)] bg-[color:var(--s2)] py-1.5 transition-colors duration-150 hover:bg-[var(--s3)] sm:hidden"
                style={{
                  fontSize: '11px',
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  color: 'var(--t2)',
                  borderRadius: 'var(--r-sm)',
                  padding: '6px 12px',
                }}
                onClick={() => exportRef.current()}
              >
                Export CSV
              </button>

              <SessionTable
                sessions={data.sessions}
                filterTab={filterTab}
                onFilterTabChange={setFilterTab}
                registerExport={bindExport}
                listContext={listContext}
              />
            </div>
          </div>
          <DashboardAppFooter />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
