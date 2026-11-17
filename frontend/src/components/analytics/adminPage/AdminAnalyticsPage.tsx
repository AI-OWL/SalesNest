'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { AnalyticsErrorCard } from '@/components/analytics/ui/ChartCard';
import { AnalyticsMotionProvider, TIMELINE } from '@/components/analytics/ui/motion';
import { Reveal } from '@/components/analytics/ui/Reveal';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import { AnalyticsReportReading, mapReportConversations, readingForSection } from '@/components/analytics/adminPage/AnalyticsReportReading';
import {
  AdminTeamAnalyticsView,
  type TeamTabId,
} from '@/components/analytics/adminPage/AdminTeamAnalyticsView';
import { TeamAnalyticsHeaderFilters } from '@/components/analytics/adminPage/TeamAnalyticsHeaderFilters';
import { CoursesAnalyticsSection } from '@/components/analytics/adminPage/CoursesAnalyticsSection';
import { VoiceLiveAnalyticsSection } from '@/components/analytics/adminPage/VoiceLiveAnalyticsSection';
import { CrmIntegrationsAnalyticsSection } from '@/components/analytics/adminPage/CrmIntegrationsAnalyticsSection';
import { OnboardingDnaAnalyticsSection } from '@/components/analytics/adminPage/OnboardingDnaAnalyticsSection';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  fetchAdminSectionInsights,
  fetchAnalyticsOverview,
  fetchAnalyticsSearchableMembers,
  fetchCoursesSection,
  fetchCrmIntegrationsAnalytics,
  fetchHatchAdminProgress,
  fetchManagerBrief,
  fetchOnboardingSection,
  fetchRepFlags,
  fetchTeamAnalytics,
  fetchVoiceLiveAnalytics,
} from '@/features/hatch-admin/api';
import {
  analyticsRangeMetricsCaption,
  analyticsRangeQueryKey,
  DEFAULT_ANALYTICS_DATE_RANGE,
  type AnalyticsCompareMode,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import {
  buildAnalyticsSearchParams,
  normalizeAnalyticsSection,
  parseCompareFromSearchParams,
  parseRangeFromSearchParams,
  parseTeamTabFromSearchParams,
  PRIMARY_ANALYTICS_TABS,
  SECONDARY_ANALYTICS_SECTIONS,
  TEAM_ANALYTICS_PRIMARY_TABS,
} from '@/lib/analytics/analyticsUrlState';
import {
  mapManagerBriefFromApi,
  mapSectionInsightFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import { fetchTeam } from '@/features/teams/api';
import { teamMemberUserIdSet, useAdminTeams } from '@/hooks/useAdminTeams';
import { cn } from '@/lib/utils';
import {
  ADMIN_ANALYTICS_SECTIONS,
  ALL_TEAMS_ID,
  useAdminAnalyticsStore,
  type AdminAnalyticsSection,
} from '@/store/adminAnalyticsStore';

function parseSectionParam(raw: string | null): AdminAnalyticsSection {
  return normalizeAnalyticsSection(raw);
}

function apiSectionId(section: AdminAnalyticsSection): string {
  if (section === 'training-calls' || section === 'voice-delivery') return 'voice';
  return section;
}

function isPracticeSection(section: AdminAnalyticsSection): boolean {
  return section === 'training-calls' || section === 'voice-delivery';
}

/** Keep visited sections in the DOM (hidden) so navigating between them does not remount charts. */
function AnalyticsSectionPanel({
  sectionId,
  active,
  className,
  children,
}: {
  sectionId: AdminAnalyticsSection;
  active: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      id={`analytics-section-${sectionId}`}
      hidden={!active}
      className={cn(!active && 'hidden', active && className)}
    >
      {children}
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const section = useMemo(
    () => parseSectionParam(searchParams.get('section')),
    [searchParams],
  );
  const selectedTeamId = useAdminAnalyticsStore((s) => s.selectedTeamId);
  const setSection = useAdminAnalyticsStore((s) => s.setSection);
  const setSelectedTeamId = useAdminAnalyticsStore((s) => s.setSelectedTeamId);
  const compareMode = useAdminAnalyticsStore((s) => s.compareMode);
  const setCompareMode = useAdminAnalyticsStore((s) => s.setCompareMode);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(() => {
    return parseRangeFromSearchParams(searchParams) ?? DEFAULT_ANALYTICS_DATE_RANGE;
  });
  const [teamAnalyticsTab, setTeamAnalyticsTab] = useState<TeamTabId>(() =>
    parseTeamTabFromSearchParams(searchParams),
  );
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [mountedSections, setMountedSections] = useState<Record<AdminAnalyticsSection, boolean>>({
    team: true,
    'training-calls': false,
    courses: false,
    'voice-delivery': false,
    crm: false,
    onboarding: false,
  });

  const replaceAnalyticsUrl = useCallback(
    (next: {
      section?: AdminAnalyticsSection;
      dateRange?: AnalyticsDateRange;
      compareMode?: AnalyticsCompareMode;
      teamId?: string;
      teamTab?: TeamTabId;
    }) => {
      const nextSection = next.section ?? section;
      const params = buildAnalyticsSearchParams({
        section: nextSection,
        dateRange: next.dateRange ?? dateRange,
        compareMode: next.compareMode ?? compareMode,
        teamId: next.teamId ?? selectedTeamId,
        teamTab: nextSection === 'team' ? (next.teamTab ?? teamAnalyticsTab) : null,
      });
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, section, dateRange, compareMode, selectedTeamId, teamAnalyticsTab],
  );

  useEffect(() => {
    const fromUrl = parseRangeFromSearchParams(searchParams);
    if (fromUrl) setDateRange(fromUrl);
    const compare = parseCompareFromSearchParams(searchParams);
    if (compare) setCompareMode(compare);
    const team = searchParams.get('team');
    if (team) setSelectedTeamId(team);
    if (section === 'team') {
      const nextTab = parseTeamTabFromSearchParams(searchParams);
      setTeamAnalyticsTab((prev) => (prev === nextTab ? prev : nextTab));
    }
  }, [searchParams, section, setCompareMode, setSelectedTeamId]);

  useEffect(() => {
    setMountedSections((prev) => (prev[section] ? prev : { ...prev, [section]: true }));
  }, [section]);

  useEffect(() => {
    setSection(section);
  }, [section, setSection]);

  // Bare /analytics (or missing section) → Team Analytics URL so the mockup landing is what admins see.
  useEffect(() => {
    if (searchParams.get('section')) return;
    replaceAnalyticsUrl({ section: 'team', teamTab: teamAnalyticsTab });
    // Only on first mount / when section param is absent.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot URL normalize
  }, [searchParams]);

  useEffect(() => {
    if (!isPracticeSection(section) && conversationId) {
      setConversationId(null);
    }
  }, [section, conversationId]);

  const onPrimaryTabChange = useCallback(
    (id: (typeof PRIMARY_ANALYTICS_TABS)[number]['id']) => {
      replaceAnalyticsUrl({
        section: id,
        teamTab: id === 'team' ? teamAnalyticsTab : undefined,
      });
    },
    [replaceAnalyticsUrl, teamAnalyticsTab],
  );

  const onTeamPrimaryTabChange = useCallback(
    (id: TeamTabId) => {
      setTeamAnalyticsTab(id);
      replaceAnalyticsUrl({ section: 'team', teamTab: id });
    },
    [replaceAnalyticsUrl],
  );

  const onDateRangeChange = useCallback(
    (range: AnalyticsDateRange) => {
      setDateRange(range);
      replaceAnalyticsUrl({ dateRange: range });
    },
    [replaceAnalyticsUrl],
  );

  const onCompareModeChange = useCallback(
    (mode: AnalyticsCompareMode) => {
      setCompareMode(mode);
      replaceAnalyticsUrl({ compareMode: mode });
    },
    [replaceAnalyticsUrl, setCompareMode],
  );

  const onTeamChange = useCallback(
    (id: string) => {
      setSelectedTeamId(id);
      replaceAnalyticsUrl({ teamId: id });
    },
    [replaceAnalyticsUrl, setSelectedTeamId],
  );

  const rangeKey = analyticsRangeQueryKey(dateRange);

  const overviewQuery = useQuery({
    queryKey: ['admin-analytics-overview', rangeKey],
    queryFn: async () => {
      const res = await fetchAnalyticsOverview(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load overview');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  // Overview already returns heatmap / KPIs / completion from the same monitoring bundle.
  // Keep this query off unless overview fails so we do not double-load the heavy path.
  const teamAnalyticsQuery = useQuery({
    queryKey: ['admin-analytics-team', rangeKey],
    queryFn: async () => {
      const res = await fetchTeamAnalytics(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load team analytics');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: section === 'team' && overviewQuery.isError,
  });

  const progressQuery = useQuery({
    queryKey: ['admin-analytics-progress'],
    queryFn: async () => {
      const res = await fetchHatchAdminProgress();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load progress');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const membersQuery = useQuery({
    queryKey: ['admin-analytics-members'],
    queryFn: async () => {
      const res = await fetchAnalyticsSearchableMembers();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load members');
      return res.data.members ?? [];
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const flagsQuery = useQuery({
    queryKey: ['admin-analytics-rep-flags'],
    queryFn: async () => {
      const res = await fetchRepFlags();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load flags');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const { teams: adminTeams, orgTeamId, loading: adminTeamsLoading } = useAdminTeams();

  const customTeamMembersQuery = useQuery({
    queryKey: ['admin-analytics-team-members', selectedTeamId],
    queryFn: async () => {
      const res = await fetchTeam(selectedTeamId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load team');
      return teamMemberUserIdSet(res.data.members ?? []);
    },
    enabled: selectedTeamId !== ALL_TEAMS_ID,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (adminTeamsLoading) return;
    if (!adminTeams.some((t) => t.id === selectedTeamId)) {
      setSelectedTeamId(orgTeamId);
      replaceAnalyticsUrl({ teamId: orgTeamId });
    }
  }, [adminTeams, adminTeamsLoading, orgTeamId, selectedTeamId, setSelectedTeamId, replaceAnalyticsUrl]);

  const voiceQuery = useQuery({
    queryKey: ['admin-analytics-voice', rangeKey, selectedTeamId],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(
        dateRange,
        selectedTeamId !== ALL_TEAMS_ID ? selectedTeamId : undefined,
      );
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load voice analytics');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const crmQuery = useQuery({
    queryKey: ['admin-analytics-crm', rangeKey],
    queryFn: async () => {
      const res = await fetchCrmIntegrationsAnalytics(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load CRM analytics');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const gapsQuery = useQuery({
    queryKey: ['admin-analytics-onboarding-section'],
    queryFn: async () => {
      const res = await fetchOnboardingSection();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load onboarding analytics');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const coursesSectionQuery = useQuery({
    queryKey: ['admin-analytics-courses-section', rangeKey, selectedTeamId],
    queryFn: async () => {
      const res = await fetchCoursesSection(dateRange, {
        teamId: selectedTeamId !== ALL_TEAMS_ID ? selectedTeamId : undefined,
      });
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load courses analytics');
      return res.data;
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const managerBriefQuery = useQuery({
    queryKey: ['admin-analytics-manager-brief', rangeKey, selectedTeamId],
    queryFn: async () => {
      const res = await fetchManagerBrief(dateRange, selectedTeamId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load manager brief');
      return mapManagerBriefFromApi(res.data);
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: true,
  });

  const sectionInsightQuery = useQuery({
    queryKey: ['admin-analytics-section-insights', section, rangeKey, selectedTeamId],
    queryFn: async () => {
      const res = await fetchAdminSectionInsights(apiSectionId(section), dateRange, {
        teamId: selectedTeamId,
      });
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load section insights');
      return mapSectionInsightFromApi(res.data);
    },
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
    enabled: section === 'team',
  });

  const repsAll = useMemo(() => {
    const base = progressQuery.data?.reps ?? overviewQuery.data?.reps ?? [];
    const names = new Map(
      (membersQuery.data ?? []).map((m) => [m.user_id, m.full_name || m.email] as const),
    );
    return base.map((r) => {
      const extra = names.get(r.user_id);
      if (r.full_name?.trim() || !extra) return r;
      return { ...r, full_name: extra };
    });
  }, [progressQuery.data, overviewQuery.data, membersQuery.data]);
  const heatmap = useMemo(
    () => overviewQuery.data?.heatmap ?? teamAnalyticsQuery.data?.heatmap ?? [],
    [overviewQuery.data?.heatmap, teamAnalyticsQuery.data?.heatmap],
  );
  const completion =
    overviewQuery.data?.completion_over_time ?? teamAnalyticsQuery.data?.completion_over_time ?? [];
  const flaggedIdsAll = useMemo(
    () => new Set(flagsQuery.data?.flagged_rep_ids ?? []),
    [flagsQuery.data],
  );
  const teamFiltered = selectedTeamId !== ALL_TEAMS_ID;
  const teamMemberIds = useMemo(() => {
    if (!teamFiltered) return null as Set<string> | null;
    if (!customTeamMembersQuery.isFetched || customTeamMembersQuery.isError) return null;
    return customTeamMembersQuery.data ?? new Set<string>();
  }, [
    teamFiltered,
    customTeamMembersQuery.data,
    customTeamMembersQuery.isFetched,
    customTeamMembersQuery.isError,
  ]);

  const reps = useMemo(() => {
    if (!teamMemberIds) return repsAll;
    return repsAll.filter((r) => teamMemberIds.has(String(r.user_id).toLowerCase()));
  }, [repsAll, teamMemberIds]);

  const scopedRepIds = useMemo(() => {
    if (!teamFiltered) return null;
    return new Set(reps.map((r) => String(r.user_id)));
  }, [reps, teamFiltered]);

  const flaggedIds = useMemo(() => {
    if (!scopedRepIds) return flaggedIdsAll;
    return new Set([...flaggedIdsAll].filter((id) => scopedRepIds.has(String(id))));
  }, [flaggedIdsAll, scopedRepIds]);

  const teamScopeLoading =
    teamFiltered &&
    (customTeamMembersQuery.isPending ||
      !customTeamMembersQuery.isFetched ||
      customTeamMembersQuery.isFetching);

  const scopedHeatmap = useMemo(() => {
    if (!teamMemberIds) return heatmap;
    return heatmap.filter((c) => teamMemberIds.has(String(c.user_id).toLowerCase()));
  }, [heatmap, teamMemberIds]);

  const sectionMeta = ADMIN_ANALYTICS_SECTIONS.find((s) => s.id === section);

  const sectionInsight = useMemo(() => {
    if (isPracticeSection(section) && voiceQuery.data?.section_insight) {
      return mapSectionInsightFromApi(voiceQuery.data.section_insight);
    }
    if (section === 'crm' && crmQuery.data?.section_insight) {
      return mapSectionInsightFromApi(crmQuery.data.section_insight);
    }
    if (section === 'onboarding' && gapsQuery.data?.section_insight) {
      return mapSectionInsightFromApi(gapsQuery.data.section_insight);
    }
    if (section === 'courses' && coursesSectionQuery.data?.section_insight) {
      return mapSectionInsightFromApi(coursesSectionQuery.data.section_insight);
    }
    return sectionInsightQuery.data ?? null;
  }, [
    section,
    voiceQuery.data,
    crmQuery.data,
    gapsQuery.data,
    coursesSectionQuery.data,
    sectionInsightQuery.data,
  ]);

  const sectionError =
    (section === 'team' && progressQuery.error) ||
    (section === 'courses' && coursesSectionQuery.error) ||
    (isPracticeSection(section) && voiceQuery.error) ||
    (section === 'crm' && crmQuery.error) ||
    (section === 'onboarding' && gapsQuery.error) ||
    null;

  const sectionFetching =
    (section === 'team' &&
      (overviewQuery.isFetching ||
        progressQuery.isFetching ||
        flagsQuery.isFetching ||
        managerBriefQuery.isFetching)) ||
    (section === 'courses' && coursesSectionQuery.isFetching) ||
    (isPracticeSection(section) && voiceQuery.isFetching) ||
    (section === 'crm' && crmQuery.isFetching) ||
    (section === 'onboarding' && gapsQuery.isFetching);

  const sectionHasCachedData =
    (section === 'team' &&
      Boolean(overviewQuery.data || progressQuery.data || managerBriefQuery.data)) ||
    (section === 'courses' && Boolean(coursesSectionQuery.data)) ||
    (isPracticeSection(section) && Boolean(voiceQuery.data)) ||
    (section === 'crm' && Boolean(crmQuery.data)) ||
    (section === 'onboarding' && Boolean(gapsQuery.data));

  const retrySection = useCallback(() => {
    if (section === 'team') {
      void overviewQuery.refetch();
      void progressQuery.refetch();
      void flagsQuery.refetch();
      void managerBriefQuery.refetch();
      return;
    }
    if (section === 'courses') {
      void coursesSectionQuery.refetch();
      return;
    }
    if (isPracticeSection(section)) {
      void voiceQuery.refetch();
      return;
    }
    if (section === 'crm') {
      void crmQuery.refetch();
      return;
    }
    void gapsQuery.refetch();
  }, [
    section,
    overviewQuery,
    progressQuery,
    flagsQuery,
    managerBriefQuery,
    coursesSectionQuery,
    voiceQuery,
    crmQuery,
    gapsQuery,
  ]);

  const conversations = useMemo(
    () => mapReportConversations(voiceQuery.data?.recent_conversations),
    [voiceQuery.data?.recent_conversations],
  );
  const selectedConversation = conversations.find((row) => row.id === conversationId) ?? null;

  useEffect(() => {
    if (conversationId && !conversations.some((row) => row.id === conversationId)) {
      setConversationId(null);
    }
  }, [conversationId, conversations]);

  const combinedReading = useMemo(
    () =>
      readingForSection({
        section,
        dateRange,
        insight: sectionInsight,
        voice: voiceQuery.data ?? null,
      }),
    [section, dateRange, sectionInsight, voiceQuery.data],
  );
  const showDateRange = section !== 'onboarding';
  const showTeamFilter = section === 'team' || section === 'training-calls' || section === 'courses';

  const teamAnalyticsSubtitle = useMemo(() => {
    if (teamAnalyticsTab === 'practice') {
      return 'Understand participation, consistency, and training follow-through.';
    }
    if (teamAnalyticsTab === 'sales') {
      return 'Compare reported revenue with your team\u2019s monthly targets.';
    }
    return 'Understand skill trends and focus your team\u2019s coaching.';
  }, [teamAnalyticsTab]);

  const primaryTabActive =
    PRIMARY_ANALYTICS_TABS.find((tab) => tab.id === section)?.id ?? 'team';
  const moreMenuActive = SECONDARY_ANALYTICS_SECTIONS.some((s) => s.id === section);

  return (
    <AnalyticsMotionProvider sequence="idle" quickActive={false}>
    <div className={cn('w-full min-w-0 overflow-x-clip bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <Reveal delay={TIMELINE.headerTitle} className="min-w-0 flex-1">
              <h1 className="text-[clamp(1.45rem,2.4vw,1.85rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
                {section === 'team' ? 'Team Analytics' : 'Analytics'}
              </h1>
              <p className="mt-2 max-w-2xl text-sn-sm leading-snug text-[color:var(--t2)]">
                {section === 'team'
                  ? teamAnalyticsSubtitle
                  : sectionMeta?.blurb ?? 'Track courses, practice, and voice delivery for your reps.'}
              </p>
            </Reveal>

            <Reveal
              delay={TIMELINE.headerControls}
              className="flex w-full min-w-0 shrink flex-col items-stretch gap-2.5 sm:w-auto sm:items-end"
            >
              {showTeamFilter ? (
                <TeamAnalyticsHeaderFilters
                  selectedTeamId={selectedTeamId}
                  onTeamChange={onTeamChange}
                  teams={adminTeams.map((t) => ({ id: t.id, name: t.name }))}
                  dateRange={dateRange}
                  onDateRangeChange={onDateRangeChange}
                  compareMode={compareMode}
                  onCompareModeChange={onCompareModeChange}
                />
              ) : (
                <>
                  {showDateRange ? (
                    <AnalyticsDateRangeControl
                      value={dateRange}
                      onChange={onDateRangeChange}
                      ariaLabel="Analytics time range"
                    />
                  ) : null}
                </>
              )}
            </Reveal>
          </div>

          <Reveal delay={TIMELINE.headerControls} className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line2)]">
            {section === 'team' ? (
              <PageSectionTabBar
                ariaLabel="Team analytics views"
                className="flex-wrap gap-x-7 gap-y-1"
                tabs={TEAM_ANALYTICS_PRIMARY_TABS}
                active={teamAnalyticsTab}
                onChange={onTeamPrimaryTabChange}
              />
            ) : (
              <PageSectionTabBar
                ariaLabel="Analytics sections"
                className="flex-wrap gap-x-7 gap-y-1"
                tabs={PRIMARY_ANALYTICS_TABS}
                active={primaryTabActive}
                onChange={onPrimaryTabChange}
              />
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                className={cn(
                  'mb-2 inline-flex items-center gap-1 pb-1 text-sn-sm font-semibold',
                  moreMenuActive
                    ? 'text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                More
                <ChevronDown className="size-3.5 opacity-70" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {section === 'team' ? (
                  <>
                    {SECONDARY_ANALYTICS_SECTIONS.map((s) => (
                      <DropdownMenuItem
                        key={s.id}
                        onSelect={() => replaceAnalyticsUrl({ section: s.id })}
                      >
                        {s.label}
                      </DropdownMenuItem>
                    ))}
                  </>
                ) : (
                  <>
                    <DropdownMenuItem
                      onSelect={() =>
                        replaceAnalyticsUrl({ section: 'team', teamTab: teamAnalyticsTab })
                      }
                    >
                      Team Analytics
                    </DropdownMenuItem>
                    {SECONDARY_ANALYTICS_SECTIONS.filter((s) => s.id !== section).map((s) => (
                      <DropdownMenuItem
                        key={s.id}
                        onSelect={() => replaceAnalyticsUrl({ section: s.id })}
                      >
                        {s.label}
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </Reveal>
        </header>

        <div className="mt-6 min-w-0 space-y-5 sm:space-y-6">
          {sectionError ? (
            <AnalyticsErrorCard
              message={(sectionError as Error).message ?? 'Please try again.'}
              onRetry={retrySection}
            />
          ) : (
            <>
              {section !== 'team' ? (
                <AnalyticsReportReading
                  combined={combinedReading}
                  conversations={isPracticeSection(section) ? conversations : []}
                  selectedId={isPracticeSection(section) ? selectedConversation?.id ?? null : null}
                  onSelect={setConversationId}
                  periodLabel={analyticsRangeMetricsCaption(dateRange)}
                />
              ) : null}

              {mountedSections.team ? (
                <AnalyticsSectionPanel
                  sectionId="team"
                  active={section === 'team'}
                  className={cn(
                    'space-y-5 sm:space-y-6',
                    section === 'team' &&
                      sectionFetching &&
                      sectionHasCachedData &&
                      'opacity-[0.88] transition-opacity duration-200',
                  )}
                >
                  <AdminTeamAnalyticsView
                    dateRange={dateRange}
                    compareMode={compareMode}
                    teamId={selectedTeamId}
                    teamScopeLoading={teamScopeLoading}
                    repIds={scopedRepIds}
                    scopedReps={reps}
                    coursesSectionData={coursesSectionQuery.data ?? null}
                    coursesLoading={coursesSectionQuery.isFetching && !coursesSectionQuery.data}
                    heatmap={scopedHeatmap}
                    tab={teamAnalyticsTab}
                    hideTabBar
                    onTabChange={(next) => {
                      setTeamAnalyticsTab(next);
                      replaceAnalyticsUrl({ section: 'team', teamTab: next });
                    }}
                  />
                </AnalyticsSectionPanel>
              ) : null}

              {mountedSections.courses ? (
                <AnalyticsSectionPanel
                  sectionId="courses"
                  active={section === 'courses'}
                  className={cn(
                    'space-y-5 sm:space-y-6',
                    section === 'courses' &&
                      sectionFetching &&
                      sectionHasCachedData &&
                      'opacity-[0.88] transition-opacity duration-200',
                  )}
                >
                  {coursesSectionQuery.data ? (
                    <CoursesAnalyticsSection
                      sectionData={coursesSectionQuery.data}
                      dateRange={dateRange}
                      heatmap={scopedHeatmap}
                    />
                  ) : null}
                </AnalyticsSectionPanel>
              ) : null}

              {mountedSections['training-calls'] ? (
                <AnalyticsSectionPanel
                  sectionId="training-calls"
                  active={section === 'training-calls'}
                  className={cn(
                    'space-y-5 sm:space-y-6',
                    section === 'training-calls' &&
                      sectionFetching &&
                      sectionHasCachedData &&
                      'opacity-[0.88] transition-opacity duration-200',
                  )}
                >
                  {voiceQuery.data ? (
                    <VoiceLiveAnalyticsSection
                      data={voiceQuery.data}
                      dateRange={dateRange}
                      focusConversation={selectedConversation}
                      members={membersQuery.data ?? []}
                    />
                  ) : null}
                </AnalyticsSectionPanel>
              ) : null}

              {mountedSections['voice-delivery'] ? (
                <AnalyticsSectionPanel
                  sectionId="voice-delivery"
                  active={section === 'voice-delivery'}
                  className={cn(
                    'space-y-5 sm:space-y-6',
                    section === 'voice-delivery' &&
                      sectionFetching &&
                      sectionHasCachedData &&
                      'opacity-[0.88] transition-opacity duration-200',
                  )}
                >
                  {voiceQuery.data ? (
                    <VoiceLiveAnalyticsSection
                      data={voiceQuery.data}
                      dateRange={dateRange}
                      focusConversation={selectedConversation}
                      members={membersQuery.data ?? []}
                    />
                  ) : null}
                </AnalyticsSectionPanel>
              ) : null}

              {mountedSections.crm ? (
                <AnalyticsSectionPanel
                  sectionId="crm"
                  active={section === 'crm'}
                  className="space-y-3"
                >
                  {crmQuery.data ? (
                    <CrmIntegrationsAnalyticsSection data={crmQuery.data} dateRange={dateRange} />
                  ) : null}
                </AnalyticsSectionPanel>
              ) : null}

              {mountedSections.onboarding ? (
                <AnalyticsSectionPanel
                  sectionId="onboarding"
                  active={section === 'onboarding'}
                  className={cn(
                    'space-y-5 sm:space-y-6',
                    section === 'onboarding' &&
                      sectionFetching &&
                      sectionHasCachedData &&
                      'opacity-[0.88] transition-opacity duration-200',
                  )}
                >
                  {gapsQuery.data ? (
                    <OnboardingDnaAnalyticsSection sectionData={gapsQuery.data} />
                  ) : null}
                </AnalyticsSectionPanel>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
    </AnalyticsMotionProvider>
  );
}
