'use client';

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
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
        className="overflow-hidden border border-[color:var(--line)] bg-[var(--s2)] p-4"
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

export default function SessionsPageClient({ data }: { data: SessionsPageData }) {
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
          <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] bg-[var(--s1)] px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <TrainingFlowBackButton href="/home" ariaLabel="Back to dashboard" tone="subtle" />
              <div className="min-w-0">
                <p
                  className="font-medium uppercase leading-none"
                  style={{ fontSize: '10px', letterSpacing: '0.07em', color: 'var(--blue)' }}
                >
                  Sessions
                </p>
                <h1 className="truncate leading-tight" style={{ fontSize: '16px', fontWeight: 600, letterSpacing: '-0.025em', color: 'var(--t1)' }}>
                  Practice history &amp; analysis
                </h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                className="hidden cursor-pointer border border-[color:var(--line2)] bg-transparent px-3 py-1.5 transition-colors duration-150 hover:bg-[var(--s2)] sm:inline-flex sm:items-center"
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
              <button
                type="button"
                className="cursor-pointer border-0 px-3.5 py-1.5 transition-colors duration-150"
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: 'white',
                  borderRadius: 'var(--r-sm)',
                  padding: '6px 14px',
                  background: 'var(--blue)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--blue-h)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'var(--blue)';
                }}
                onClick={() => router.push('/training')}
              >
                Start session
              </button>
            </div>
          </header>

          <div className="sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--bg)]">
            <div className="mx-auto w-full max-w-[1400px] space-y-4 px-6 py-5">
              <p className="m-0 max-w-2xl" style={{ fontSize: '11px', lineHeight: 1.5, color: 'var(--t3)', letterSpacing: '-0.01em' }}>
                Which reps practiced, how they did, and what needs your attention — scan metrics, then open any row for
                AI coaching detail.
              </p>

              <SessionsMetrics metrics={data.metrics} onViewNeedsSessions={() => setFilterTab('needs')} />

              <button
                type="button"
                className="cursor-pointer border border-[color:var(--line2)] bg-transparent py-1.5 transition-colors duration-150 hover:bg-[var(--s2)] sm:hidden"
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
              />
            </div>

            <DashboardAppFooter />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
