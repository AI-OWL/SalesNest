'use client';

import { Suspense, useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PageHeader } from '@/components/ui/PageHeader';
import type { SessionsPageData } from '@/lib/types/sessions';
import { SessionsMetrics } from '@/components/sessions/SessionsMetrics';
import type { SessionTabId } from '@/components/sessions/sessionFilters';
import { RankingsTabContent } from '@/features/leaderboard/RankingsTabContent';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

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

type TabId = 'sessions' | 'rankings';

function TeamPageInner({ data }: { data: SessionsPageData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { role } = useAuthStore();

  const [activeTab, setActiveTab] = useState<TabId>(
    searchParams.get('tab') === 'rankings' ? 'rankings' : 'sessions',
  );
  const [filterTab, setFilterTab] = useState<SessionTabId>('all');
  const exportRef = useRef(() => {});

  const bindExport = useCallback((fn: () => void) => {
    exportRef.current = fn;
  }, []);

  const showRankingsTab = role !== 'salesrep';

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg)]">
          {/* Sticky header — does not scroll */}
          <PageHeader
            overline="Team"
            title="Practice & rankings"
            description="Track who's practicing, how they're performing, and where they stand on the board."
            backHref="/workspace"
            backLabel="Back to workspace"
            actions={
              activeTab === 'sessions' ? (
                <>
                  <button
                    type="button"
                    className="btn-ghost hidden text-[11px] font-medium sm:inline-flex"
                    onClick={() => exportRef.current()}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    className="btn-primary text-[11px] font-semibold"
                    onClick={() => router.push('/training')}
                  >
                    Start session
                  </button>
                </>
              ) : null
            }
          />

          {showRankingsTab && (
            <div className="shrink-0 px-7 pb-4 pt-4">
              <div
                className="inline-flex rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s2)] p-0.5"
                role="tablist"
                aria-label="Team view"
              >
                {(['sessions', 'rankings'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      'rounded-[calc(var(--r-md)-2px)] px-4 py-1.5 text-[12px] font-semibold transition-all capitalize',
                      activeTab === tab
                        ? 'bg-[var(--bg)] text-[color:var(--t1)] shadow-sm'
                        : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Scrollable content area */}
          <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-y-auto">
            {/* Sessions tab — always mounted while tab bar is visible */}
            <div className={cn('mx-auto w-full max-w-[1400px] space-y-4 px-7 pb-7 pt-1', activeTab !== 'sessions' && 'hidden')}>
              <SessionsMetrics
                metrics={data.metrics}
                onViewNeedsSessions={() => setFilterTab('needs')}
              />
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
                listContext="team"
              />
            </div>

            {/* Rankings tab — pre-mounted so data fetches immediately in background */}
            {showRankingsTab && (
              <div className={cn(activeTab !== 'rankings' && 'hidden')}>
                <RankingsTabContent />
              </div>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

export default function TeamPageClient({ data }: { data: SessionsPageData }) {
  return (
    <Suspense>
      <TeamPageInner data={data} />
    </Suspense>
  );
}
