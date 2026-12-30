'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { History, Plus, UserPlus, UsersRound } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import type { SessionsPageData } from '@/lib/types/sessions';
import { SessionsMetrics } from '@/components/sessions/SessionsMetrics';
import type { SessionTabId } from '@/components/sessions/sessionFilters';
import { RankingsTabContent } from '@/features/leaderboard/RankingsTabContent';
import { TeamTabContent } from '@/features/team/TeamTabContent';
import { TeamConnectionsTabContent } from '@/features/team/TeamConnectionsTabContent';
import { CustomTeamsTabContent } from '@/features/team/CustomTeamsTabContent';
import {
  TeamManagerTabBar,
  parseTeamManagerTab,
  type TeamManagerTabId,
} from '@/features/team/TeamManagerTabBar';
import { useAuthStore } from '@/store/authStore';
import { useInvitationsStore } from '@/store/invitationsStore';
import { isStaffRole } from '@/lib/auth/roles';
import { cn } from '@/lib/utils';

const teamInviteButtonClass =
  'inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40';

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
  const { role, profile } = useAuthStore();
  const { paywallStatus, checkPaywall } = useInvitationsStore();
  const outOfSeats = Boolean(paywallStatus?.requires_payment);

  useEffect(() => {
    if (role === 'admin' || role === 'owner') void checkPaywall();
  }, [role, checkPaywall]);

  const isManagerView = role !== 'salesrep' && role != null;
  const isAdmin = role === 'admin';
  const isStaff = isStaffRole(role);

  const [managerTab, setManagerTab] = useState<TeamManagerTabId>(() =>
    parseTeamManagerTab(searchParams.get('tab')),
  );

  const [rankingsFocusUserId, setRankingsFocusUserId] = useState<string | null>(() =>
    searchParams.get('rep'),
  );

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
      } else if (tab === 'teams') {
        setRankingsFocusUserId(null);
        router.replace('/team?tab=teams', { scroll: false });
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
    if (!profile) return;
    if (managerTab === 'connections' && !isAdmin) {
      switchManagerTab('team');
    }
  }, [profile, managerTab, isAdmin, switchManagerTab]);

  /** Reps: Practice sessions | Teams. Managers keep the full org tabs. */
  const [repTab, setRepTab] = useState<'practice' | 'teams'>(() =>
    searchParams.get('tab') === 'teams' ? 'teams' : 'practice',
  );

  useEffect(() => {
    if (isManagerView) return;
    setRepTab(searchParams.get('tab') === 'teams' ? 'teams' : 'practice');
  }, [isManagerView, searchParams]);

  const switchRepTab = useCallback(
    (tab: 'practice' | 'teams') => {
      setRepTab(tab);
      router.replace(tab === 'teams' ? '/team?tab=teams' : '/team', { scroll: false });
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

  const managerHeader = (() => {
    if (managerTab === 'connections') {
      return {
        title: 'Connected accounts',
        description:
          'See which reps have linked Slack, Gmail, and other team tools. Send reminders to reps who still need to connect.',
      };
    }
    if (managerTab === 'teams') {
      return {
        title: 'Teams',
        description:
          'Create a team group from your sales reps to assign training and track coaching together.',
      };
    }
    if (managerTab === 'rankings') {
      return {
        title: 'Leaderboard',
        description: 'See how everyone ranks on the practice board and open coaching insights.',
      };
    }
    return {
      title: 'Your Team',
      description: 'Floor readiness, Hatch progress, and coaching needs.',
    };
  })();

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
          <PageHeader
            className="border-b-0 max-md:flex-wrap max-sm:px-4 max-md:[&>div:first-child]:basis-full max-md:[&>div:last-child]:shrink max-md:[&>div:last-child]:justify-start"
            overline="Team"
            title={
              isManagerView
                ? managerHeader.title
                : repTab === 'teams'
                  ? 'Your teams'
                  : 'Practice sessions'
            }
            description={
              isManagerView
                ? managerHeader.description
                : repTab === 'teams'
                  ? 'Teams you belong to, members, and what the group is working on.'
                  : 'Review your practice sessions and track how you are performing.'
            }
            actions={
              isManagerView ? (
                managerTab === 'teams' ? (
                  isStaff ? (
                    <Link href="/team?tab=teams&create=1" className={teamInviteButtonClass}>
                      <Plus className="size-4" aria-hidden />
                      Create team
                    </Link>
                  ) : null
                ) : managerTab === 'team' ? (
                  <>
                    {paywallStatus && paywallStatus.team_member_limit > 0 ? (
                      <span
                        title={paywallStatus.message || 'Includes pending invitations'}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[13px] tabular-nums text-[color:var(--t2)]"
                      >
                        {outOfSeats ? <span aria-hidden className="size-1.5 rounded-full bg-[color:var(--a)]" /> : null}
                        {paywallStatus.team_member_count} / {paywallStatus.team_member_limit} seats used
                        <span aria-hidden>·</span>
                        <Link
                          href="/billing?adjust=seats"
                          aria-label="Manage seats"
                          className="rounded font-medium text-[color:var(--blue)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
                        >
                          Manage
                        </Link>
                      </span>
                    ) : null}
                    {outOfSeats ? (
                      <Link href="/billing?adjust=seats" className={teamInviteButtonClass}>
                        Upgrade seats
                      </Link>
                    ) : (
                      <Link href="/team/invite" className={teamInviteButtonClass}>
                        <Plus className="size-4" aria-hidden />
                        Invite rep
                      </Link>
                    )}
                  </>
                ) : outOfSeats ? (
                  <Link href="/billing?adjust=seats" className={teamInviteButtonClass}>
                    Upgrade seats
                  </Link>
                ) : (
                  <Link href="/team/invite" className={teamInviteButtonClass}>
                    <UserPlus className="size-4" aria-hidden />
                    Invite member
                  </Link>
                )
              ) : repTab === 'practice' ? (
                <>
                  <button
                    type="button"
                    className="btn-ghost hidden text-sn-xs font-medium sm:inline-flex"
                    onClick={() => exportRef.current()}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    className="btn-primary text-sn-xs font-semibold"
                    onClick={() => router.push('/training')}
                  >
                    Start session
                  </button>
                </>
              ) : null
            }
          />

          {isManagerView ? (
            <div className="mx-auto w-full min-w-0 max-w-none px-4 pb-2 pt-1 sm:px-7">
              <TeamManagerTabBar
                active={managerTab}
                onChange={(tab) => switchManagerTab(tab)}
                showConnectionsTab={isAdmin}
                showOrgTabs
              />
            </div>
          ) : (
            <div className="mx-auto w-full min-w-0 max-w-none px-4 pb-2 pt-1 sm:px-7">
              <div
                role="tablist"
                aria-label="Your team views"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
              >
                {(
                  [
                    { id: 'teams' as const, label: 'Teams', icon: UsersRound },
                    { id: 'practice' as const, label: 'Practice', icon: History },
                  ] as const
                ).map((tab) => {
                  const selected = repTab === tab.id;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => switchRepTab(tab.id)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-sn-sm font-semibold transition-all duration-150',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s1)]',
                        selected
                          ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
                          : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isManagerView ? (
            <>
              <div className={cn(managerTab !== 'team' && 'hidden')} aria-hidden={managerTab !== 'team'}>
                <TeamTabContent
                  onViewRankings={handleViewRankings}
                  driveTopLoader={managerTab === 'team'}
                />
              </div>
              <div className={cn(managerTab !== 'rankings' && 'hidden')} aria-hidden={managerTab !== 'rankings'}>
                <RankingsTabContent
                  focusUserId={rankingsFocusUserId}
                  onFocusConsumed={() => setRankingsFocusUserId(null)}
                />
              </div>
              {isAdmin ? (
                <div className={cn(managerTab !== 'connections' && 'hidden')} aria-hidden={managerTab !== 'connections'}>
                  <TeamConnectionsTabContent driveTopLoader={managerTab === 'connections'} />
                </div>
              ) : null}
              <div className={cn(managerTab !== 'teams' && 'hidden')} aria-hidden={managerTab !== 'teams'}>
                <CustomTeamsTabContent active={managerTab === 'teams'} />
              </div>
            </>
          ) : (
            <>
              <div className={cn(repTab !== 'practice' && 'hidden')} aria-hidden={repTab !== 'practice'}>
                <div className="mx-auto w-full min-w-0 max-w-none space-y-4 px-4 pb-10 pt-2 sm:px-7">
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
              </div>
              <div className={cn(repTab !== 'teams' && 'hidden')} aria-hidden={repTab !== 'teams'}>
                <CustomTeamsTabContent active={repTab === 'teams'} />
              </div>
            </>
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
