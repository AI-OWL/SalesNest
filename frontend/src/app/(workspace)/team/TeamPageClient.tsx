'use client';

import { Suspense, useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import type { SessionsPageData } from '@/lib/types/sessions';
import { SessionsMetrics } from '@/components/sessions/SessionsMetrics';
import type { SessionTabId } from '@/components/sessions/sessionFilters';
import { RankingsTabContent } from '@/features/leaderboard/RankingsTabContent';
import { TeamTabContent } from '@/features/team/TeamTabContent';
import {
  TeamManagerTabBar,
  parseTeamManagerTab,
  type TeamManagerTabId,
} from '@/features/team/TeamManagerTabBar';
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

function TeamPageInner({ data }: { data: SessionsPageData }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { role } = useAuthStore();

  const isManagerView = role !== 'salesrep' && role != null;

  const [managerTab, setManagerTab] = useState<TeamManagerTabId>(() =>
    parseTeamManagerTab(searchParams.get('tab')),
  );

  const [rankingsFocusUserId, setRankingsFocusUserId] = useState<string | null>(() =>
    searchParams.get('rep'),
  );

  const switchManagerTab = useCallback(
    (tab: TeamManagerTabId, repId?: string | null) => {
      setManagerTab(tab);
      if (tab === 'rankings' && repId) {
        setRankingsFocusUserId(repId);
        router.replace(`/team?tab=rankings&rep=${encodeURIComponent(repId)}`, { scroll: false });
      } else if (tab === 'rankings') {
        router.replace('/team?tab=rankings', { scroll: false });
      } else {
        setRankingsFocusUserId(null);
        router.replace('/team?tab=team', { scroll: false });
      }
    },
    [router],
  );

  const handleViewRankings = useCallback(
    (userId: string) => {
      switchManagerTab('rankings', userId);
    },
    [switchManagerTab],
  );

  const [filterTab, setFilterTab] = useState<SessionTabId>('all');
  const exportRef = useRef(() => {});

  const bindExport = useCallback((fn: () => void) => {
    exportRef.current = fn;
  }, []);

  const managerHeader =
    managerTab === 'rankings'
      ? {
          title: 'Team & rankings',
          description: 'See how everyone ranks on the practice board and open coaching insights.',
        }
      : {
          title: 'Team & rankings',
          description: 'Manage your roster, coach reps, and see how everyone ranks.',
        };

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
          <PageHeader
            className="bg-transparent"
            bottomBorder={false}
            overline="Team"
            title={isManagerView ? managerHeader.title : 'Practice sessions'}
            description={
              isManagerView
                ? managerHeader.description
                : 'Review your practice sessions and track how you are performing.'
            }
            actions={
              isManagerView ? (
                <Link
                  href="/team/invite"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98]"
                >
                  <UserPlus className="size-4" aria-hidden />
                  Invite rep
                </Link>
              ) : (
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
              )
            }
          />

          {isManagerView ? (
            <div className="mx-auto w-full max-w-[1400px] px-7 pt-2">
              <TeamManagerTabBar
                active={managerTab}
                onChange={(tab) => switchManagerTab(tab)}
              />
            </div>
          ) : null}

          {isManagerView ? (
            <>
              <div className={cn(managerTab !== 'team' && 'hidden', 'pt-6')} aria-hidden={managerTab !== 'team'}>
                <TeamTabContent onViewRankings={handleViewRankings} />
              </div>
              <div className={cn(managerTab !== 'rankings' && 'hidden', 'pt-6')} aria-hidden={managerTab !== 'rankings'}>
                <RankingsTabContent
                  focusUserId={rankingsFocusUserId}
                  onFocusConsumed={() => setRankingsFocusUserId(null)}
                />
              </div>
            </>
          ) : (
            <div className="mx-auto w-full max-w-[1400px] space-y-4 px-7 pb-10 pt-2">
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
          )}
    </div>
  );
}

export default function TeamPageClient({ data }: { data: SessionsPageData }) {
  return (
    <Suspense>
      <TeamPageInner data={data} />
    </Suspense>
  );
}
