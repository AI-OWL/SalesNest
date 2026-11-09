'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
import {
  analyticsRangeMetricsCaption,
  analyticsRangeQueryKey,
  DEFAULT_ANALYTICS_DATE_RANGE,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import {
  mapManagerBriefFromApi,
  mapSectionInsightFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import { cn } from '@/lib/utils';
import {
  ADMIN_ANALYTICS_SECTIONS,
  ALL_TEAMS_ID,
  useAdminAnalyticsStore,
  type AdminAnalyticsSection,
} from '@/store/adminAnalyticsStore';

function parseSectionParam(raw: string | null): AdminAnalyticsSection {
  if (raw && ADMIN_ANALYTICS_SECTIONS.some((s) => s.id === raw)) {
    return raw as AdminAnalyticsSection;
  }
  return 'team';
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
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const [teamAnalyticsTab, setTeamAnalyticsTab] = useState<TeamTabId>('skills');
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

  const scopedRepIds = useMemo(() => {
    if (!teamFiltered) return null;
    return new Set(reps.map((r) => r.user_id));
  }, [reps, teamFiltered]);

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
    (section === 'team' && progressQuery.error) ||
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

  const teamAnalyticsSubtitle = useMemo(() => {
    if (teamAnalyticsTab === 'practice') {
      return 'Understand participation, consistency, and training follow-through.';
    }
    if (teamAnalyticsTab === 'sales') {
      return 'Compare reported revenue with your team\u2019s monthly targets.';
    }
    return 'Understand skill trends and focus your team\u2019s coaching.';
  }, [teamAnalyticsTab]);

  return (
    <AnalyticsMotionProvider sequence="idle" quickActive={false}>
    <div className={cn('w-full min-w-0 overflow-x-clip bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <Reveal delay={TIMELINE.headerTitle} className="min-w-0 flex-1">
              {section === 'team' ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[clamp(1.45rem,2.4vw,1.85rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
                      Team Analytics
                    </h1>
                  </div>
                  <p className="mt-2 max-w-2xl text-sn-sm leading-snug text-[color:var(--t2)]">
                    {teamAnalyticsSubtitle}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                    Analytics
                  </p>
                  <h1 className="mt-1.5 text-[clamp(1.45rem,2.4vw,1.7rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
                    {sectionMeta?.label ?? 'Analytics'}
                  </h1>
                </>
              )}
            </Reveal>

            <Reveal
              delay={TIMELINE.headerControls}
              className="flex w-full min-w-0 max-w-full shrink flex-col items-stretch gap-2.5 sm:w-auto sm:max-w-[min(100%,42rem)] sm:items-end"
            >
              {section === 'team' && showTeamFilter ? (
                <TeamAnalyticsHeaderFilters
                  selectedTeamId={selectedTeamId}
                  onTeamChange={setSelectedTeamId}
                  teams={[
                    { id: ALL_TEAMS_ID, name: 'All teams' },
                    ...(cohortsQuery.data ?? [])
                      .filter((t) => t.id !== ALL_TEAMS_ID)
                      .map((t) => ({ id: t.id, name: t.name })),
                  ]}
                  dateRange={dateRange}
                  onDateRangeChange={setDateRange}
                  compareMode={compareMode}
                  onCompareModeChange={setCompareMode}
                />
              ) : (
                <>
                  {showDateRange ? (
                    <AnalyticsDateRangeControl
                      value={dateRange}
                      onChange={setDateRange}
                      ariaLabel="Analytics time range"
                    />
                  ) : null}
                </>
              )}
            </Reveal>
          </div>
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
                  conversations={section === 'voice' ? conversations : []}
                  selectedId={section === 'voice' ? selectedConversation?.id ?? null : null}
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
                    repIds={scopedRepIds}
                    scopedReps={reps}
                    coursesSectionData={coursesSectionQuery.data ?? null}
                    coursesLoading={coursesSectionQuery.isFetching && !coursesSectionQuery.data}
                    heatmap={scopedHeatmap}
                    onTabChange={setTeamAnalyticsTab}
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
