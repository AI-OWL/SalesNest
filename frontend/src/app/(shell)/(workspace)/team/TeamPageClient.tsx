'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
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
import { TeamConnectionsTabContent } from '@/features/team/TeamConnectionsTabContent';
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
  const isAdmin = role === 'admin';

  const [managerTab, setManagerTab] = useState<TeamManagerTabId>(() =>
    parseTeamManagerTab(searchParams.get('tab')),
  );

  /** Lazy-mount tabs on first visit, then keep them alive for instant switches. */
  const [mountedTabs, setMountedTabs] = useState<Set<TeamManagerTabId>>(
    () => new Set([parseTeamManagerTab(searchParams.get('tab'))]),
  );

  const [rankingsFocusUserId, setRankingsFocusUserId] = useState<string | null>(() =>
    searchParams.get('rep'),
  );

  useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(managerTab)) return prev;
      const next = new Set(prev);
      next.add(managerTab);
      return next;
    });
  }, [managerTab]);

  // Warm other tabs in the background after Members paints so first switches feel instant.
  useEffect(() => {
    if (!isManagerView) return;
    const warmRankings = window.setTimeout(() => {
      setMountedTabs((prev) => {
        if (prev.has('rankings')) return prev;
        const next = new Set(prev);
        next.add('rankings');
        return next;
      });
    }, 1_400);
    const warmConnections = isAdmin
      ? window.setTimeout(() => {
          setMountedTabs((prev) => {
            if (prev.has('connections')) return prev;
            const next = new Set(prev);
            next.add('connections');
            return next;
          });
        }, 2_400)
      : null;
    return () => {
      window.clearTimeout(warmRankings);
      if (warmConnections) window.clearTimeout(warmConnections);
    };
  }, [isManagerView, isAdmin]);

  const switchManagerTab = useCallback(
    (tab: TeamManagerTabId, repId?: string | null) => {
      if (tab === 'connections' && !isAdmin) {
        tab = 'team';
      }
      setManagerTab(tab);
      if (tab === 'rankings' && repId) {
        setRankingsFocusUserId(repId);
        router.replace(`/team?tab=rankings&rep=${encodeURIComponent(repId)}`, { scroll: false });
      } else if (tab === 'rankings') {
        router.replace('/team?tab=rankings', { scroll: false });
      } else if (tab === 'connections') {
        setRankingsFocusUserId(null);
        router.replace('/team?tab=connections', { scroll: false });
      } else {
        setRankingsFocusUserId(null);
        router.replace('/team?tab=team', { scroll: false });
      }
    },
    [router, isAdmin],
  );

  const tabParam = searchParams.get('tab');
  const repParam = searchParams.get('rep');

  useEffect(() => {
    const fromUrl = parseTeamManagerTab(tabParam);
    setManagerTab((prev) => (prev === fromUrl ? prev : fromUrl));
    setRankingsFocusUserId((prev) => (prev === repParam ? prev : repParam));
  }, [tabParam, repParam]);

  useEffect(() => {
    if (managerTab === 'connections' && !isAdmin) {
      switchManagerTab('team');
    }
  }, [managerTab, isAdmin, switchManagerTab]);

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

  const managerHeader = (() => {
    if (managerTab === 'connections') {
      return {
        title: 'Connected accounts',
        description:
          'See which reps have linked Slack, Gmail, and other team tools. Send reminders to reps who still need to connect.',
      };
    }
    if (managerTab === 'rankings') {
      return {
        title: 'Leaderboard',
        description: 'See how everyone ranks on the practice board and open coaching insights.',
      };
    }
    return {
      title: 'Your team',
      description: 'Manage members, roles, invitations, and training progress.',
    };
  })();

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
          <PageHeader
            className="border-b-0 transition-[opacity] duration-200"
            overline="Team"
            title={isManagerView ? managerHeader.title : 'Practice sessions'}
            description={
              isManagerView
                ? managerHeader.description
                : 'Review your practice sessions and track how you are performing.'
            }
            actions={
              isManagerView ? (
                // Roster tables render inline on the Members tab , no separate "View reps/roster" CTA.
                <Link
                  href="/team/invite"
                  className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98]"
                >
                  <UserPlus className="size-4" aria-hidden />
                  Invite member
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
            <div className="mx-auto w-full max-w-[1400px] px-7 pb-2 pt-1">
              <TeamManagerTabBar
                active={managerTab}
                onChange={(tab) => switchManagerTab(tab)}
                showConnectionsTab={isAdmin}
              />
            </div>
          ) : null}

          {isManagerView ? (
            <div className="relative">
              {mountedTabs.has('team') ? (
                <div
                  role="tabpanel"
                  aria-hidden={managerTab !== 'team'}
                  hidden={managerTab !== 'team'}
                  className={cn(
                    managerTab === 'team' &&
                      'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200',
                  )}
                >
                  <TeamTabContent
                    active={managerTab === 'team'}
                    onViewRankings={handleViewRankings}
                  />
                </div>
              ) : null}
              {mountedTabs.has('rankings') ? (
                <div
                  role="tabpanel"
                  aria-hidden={managerTab !== 'rankings'}
                  hidden={managerTab !== 'rankings'}
                  className={cn(
                    managerTab === 'rankings' &&
                      'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200',
                  )}
                >
                  <RankingsTabContent
                    active={managerTab === 'rankings'}
                    focusUserId={rankingsFocusUserId}
                    onFocusConsumed={() => setRankingsFocusUserId(null)}
                  />
                </div>
              ) : null}
              {isAdmin && mountedTabs.has('connections') ? (
                <div
                  role="tabpanel"
                  aria-hidden={managerTab !== 'connections'}
                  hidden={managerTab !== 'connections'}
                  className={cn(
                    managerTab === 'connections' &&
                      'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200',
                  )}
                >
                  <TeamConnectionsTabContent active={managerTab === 'connections'} />
                </div>
              ) : null}
            </div>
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
