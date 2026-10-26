'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AnalyticsErrorCard } from '@/components/analytics/ui/ChartCard';
import { AnalyticsMotionProvider, TIMELINE } from '@/components/analytics/ui/motion';
import { Reveal } from '@/components/analytics/ui/Reveal';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import { SELECT_TRIGGER_COMPACT } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { AnalyticsReportReading, mapReportConversations, readingForSection } from '@/components/analytics/adminPage/AnalyticsReportReading';
import { TeamAnalyticsSection } from '@/components/analytics/adminPage/TeamAnalyticsSection';
import { CoursesAnalyticsSection } from '@/components/analytics/adminPage/CoursesAnalyticsSection';
import { VoiceLiveAnalyticsSection } from '@/components/analytics/adminPage/VoiceLiveAnalyticsSection';
import { CrmIntegrationsAnalyticsSection } from '@/components/analytics/adminPage/CrmIntegrationsAnalyticsSection';
import { OnboardingDnaAnalyticsSection } from '@/components/analytics/adminPage/OnboardingDnaAnalyticsSection';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  fetchAdminCohorts,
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
import { analyticsRangeMetricsCaption, analyticsRangeQueryKey, DEFAULT_ANALYTICS_DATE_RANGE, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  mapManagerBriefFromApi,
  mapSectionInsightFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import { wording } from '@/lib/wording/wording';
import { cn } from '@/lib/utils';
import {
  ADMIN_ANALYTICS_SECTIONS,
  ALL_TEAMS_ID,
  useAdminAnalyticsStore,
  type AdminAnalyticsSection,
} from '@/store/adminAnalyticsStore';

const SECTION_TABS = [
  { id: 'team' as const, label: 'Team' },
  { id: 'courses' as const, label: 'Training' },
  { id: 'voice' as const, label: 'Training Hub' },
  { id: 'crm' as const, label: 'CRM' },
  { id: 'onboarding' as const, label: 'Onboarding' },
] as const;

function parseSectionParam(raw: string | null): AdminAnalyticsSection {
  if (raw && ADMIN_ANALYTICS_SECTIONS.some((s) => s.id === raw)) {
    return raw as AdminAnalyticsSection;
  }
  return 'team';
}

/** Keep tab panels in the DOM (hidden) so switching tabs does not remount charts. */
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
      role="tabpanel"
      id={`analytics-tabpanel-${sectionId}`}
      aria-labelledby={`analytics-tab-${sectionId}`}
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
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [mountedSections, setMountedSections] = useState<Record<AdminAnalyticsSection, boolean>>({
    team: true,
    courses: false,
    voice: false,
    crm: false,
    onboarding: false,
  });

  useEffect(() => {
    setMountedSections((prev) => (prev[section] ? prev : { ...prev, [section]: true }));
  }, [section]);

  useEffect(() => {
    setSection(section);
  }, [section, setSection]);

  useEffect(() => {
    if (section !== 'voice' && conversationId) {
      setConversationId(null);
    }
  }, [section, conversationId]);

  const handleSectionChange = useCallback(
    (next: AdminAnalyticsSection) => {
      if (next === section) return;
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams, section],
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

  const cohortsQuery = useQuery({
    queryKey: ['admin-analytics-cohorts'],
    queryFn: async () => {
      const res = await fetchAdminCohorts();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load teams');
      return res.data.teams ?? [];
    },
    staleTime: 5 * 60_000,
    enabled: true,
  });

  const voiceQuery = useQuery({
    queryKey: ['admin-analytics-voice', rangeKey],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(dateRange);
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
      const res = await fetchCoursesSection(dateRange);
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
      const res = await fetchAdminSectionInsights(section, dateRange, {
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
  const flaggedIds = useMemo(
    () => new Set(flagsQuery.data?.flagged_rep_ids ?? []),
    [flagsQuery.data],
  );
  const teamFiltered = selectedTeamId !== ALL_TEAMS_ID;
  const reps = useMemo(() => {
    if (!teamFiltered) return repsAll;
    return repsAll.filter((r) => r.course_id === selectedTeamId);
  }, [repsAll, selectedTeamId, teamFiltered]);

  const scopedHeatmap = useMemo(() => {
    if (!teamFiltered) return heatmap;
    if (!heatmap.some((c) => c.course_id)) return heatmap;
    return heatmap.filter((c) => c.course_id === selectedTeamId);
  }, [heatmap, selectedTeamId, teamFiltered]);

  const sectionMeta = ADMIN_ANALYTICS_SECTIONS.find((s) => s.id === section);

  const sectionInsight = useMemo(() => {
    if (section === 'voice' && voiceQuery.data?.section_insight) {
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
    (section === 'team' && (overviewQuery.error || progressQuery.error || flagsQuery.error)) ||
    (section === 'courses' && coursesSectionQuery.error) ||
    (section === 'voice' && voiceQuery.error) ||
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
    (section === 'voice' && voiceQuery.isFetching) ||
    (section === 'crm' && crmQuery.isFetching) ||
    (section === 'onboarding' && gapsQuery.isFetching);

  const sectionHasCachedData =
    (section === 'team' &&
      Boolean(overviewQuery.data || progressQuery.data || managerBriefQuery.data)) ||
    (section === 'courses' && Boolean(coursesSectionQuery.data)) ||
    (section === 'voice' && Boolean(voiceQuery.data)) ||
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
    if (section === 'voice') {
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
  const showTeamFilter = section === 'team';

  return (
    <AnalyticsMotionProvider sequence="idle" quickActive={false}>
    <div className={cn('w-full min-w-0 overflow-x-clip bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <Reveal delay={TIMELINE.headerTitle} className="min-w-0 flex-1">
              <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                Analytics
              </p>
              <h1 className="mt-1.5 text-[clamp(1.45rem,2.4vw,1.7rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
                {section === 'team'
                  ? wording.manager.screens.analytics.defaultView
                  : (sectionMeta?.label ?? 'Analytics')}
              </h1>
            </Reveal>

            <Reveal delay={TIMELINE.headerControls} className="flex w-full shrink-0 flex-col items-stretch gap-2.5 sm:w-auto sm:flex-row sm:items-center">
              {showTeamFilter ? (
                <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                  <SelectTrigger
                    className={cn(A_FOCUS, SELECT_TRIGGER_COMPACT, 'h-10 min-w-[11rem] sm:w-[14rem]')}
                    aria-label="Team filter"
                  >
                    <SelectValue placeholder="All teams" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_TEAMS_ID}>All teams</SelectItem>
                    {(cohortsQuery.data ?? [])
                      .filter((t) => t.id !== ALL_TEAMS_ID)
                      .map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              ) : null}
              {showDateRange ? (
                <AnalyticsDateRangeControl
                  value={dateRange}
                  onChange={setDateRange}
                  ariaLabel="Analytics time range"
                />
              ) : null}
            </Reveal>
          </div>

          <Reveal delay={TIMELINE.headerTabs}>
            <div className="overflow-x-auto border-b border-[color:var(--line2)]">
              <PageSectionTabBar
                tabs={SECTION_TABS}
                active={section}
                onChange={handleSectionChange}
                ariaLabel="Analytics section"
                className="min-w-max gap-6 sm:gap-7"
              />
            </div>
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
              <AnalyticsReportReading
                combined={combinedReading}
                conversations={section === 'voice' ? conversations : []}
                selectedId={section === 'voice' ? selectedConversation?.id ?? null : null}
                onSelect={setConversationId}
                periodLabel={analyticsRangeMetricsCaption(dateRange)}
              />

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
                  <TeamAnalyticsSection
                    reps={reps}
                    heatmap={scopedHeatmap}
                    completion={completion}
                    flaggedIds={flaggedIds}
                    teamFiltered={teamFiltered}
                    dateRange={dateRange}
                    managerBrief={managerBriefQuery.data ?? null}
                    workspaceKpis={
                      overviewQuery.data?.workspace_kpis ??
                      teamAnalyticsQuery.data?.workspace_kpis ??
                      null
                    }
                    scoreDistribution={
                      overviewQuery.data?.score_distribution ??
                      teamAnalyticsQuery.data?.score_distribution ??
                      []
                    }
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

              {mountedSections.voice ? (
                <AnalyticsSectionPanel
                  sectionId="voice"
                  active={section === 'voice'}
                  className={cn(
                    'space-y-5 sm:space-y-6',
                    section === 'voice' &&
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
