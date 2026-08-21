'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import {
  AdminAnalyticsSkeleton,
  AdminAnalyticsToolbar,
  AdminToolbarField,
  PANEL_MOTION,
  SELECT_TRIGGER_COMPACT,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { AdminInsightsPanel } from '@/components/analytics/adminPage/AdminInsightsPanel';
import { TeamAnalyticsSection } from '@/components/analytics/adminPage/TeamAnalyticsSection';
import { CoursesAnalyticsSection } from '@/components/analytics/adminPage/CoursesAnalyticsSection';
import { VoiceLiveAnalyticsSection } from '@/components/analytics/adminPage/VoiceLiveAnalyticsSection';
import { CrmIntegrationsAnalyticsSection } from '@/components/analytics/adminPage/CrmIntegrationsAnalyticsSection';
import { OnboardingDnaAnalyticsSection } from '@/components/analytics/adminPage/OnboardingDnaAnalyticsSection';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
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
import {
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

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sectionRaw = useAdminAnalyticsStore((s) => s.section);
  const section = ADMIN_ANALYTICS_SECTIONS.some((s) => s.id === sectionRaw) ? sectionRaw : 'team';
  const selectedTeamId = useAdminAnalyticsStore((s) => s.selectedTeamId);
  const setSection = useAdminAnalyticsStore((s) => s.setSection);
  const setSelectedTeamId = useAdminAnalyticsStore((s) => s.setSelectedTeamId);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);

  useEffect(() => {
    const param = searchParams.get('section');
    if (!param) return;
    const fromUrl = parseSectionParam(param);
    if (fromUrl !== sectionRaw) {
      setSection(fromUrl);
    }
  }, [searchParams, sectionRaw, setSection]);

  const handleSectionChange = useCallback(
    (next: AdminAnalyticsSection) => {
      setSection(next);
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams, setSection],
  );

  const rangeKey = analyticsRangeQueryKey(dateRange);

  const overviewQuery = useQuery({
    queryKey: ['admin-analytics-overview', rangeKey],
    queryFn: async () => {
      const res = await fetchAnalyticsOverview(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load overview');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
    enabled: section === 'team' || section === 'courses',
  });

  const teamAnalyticsQuery = useQuery({
    queryKey: ['admin-analytics-team', rangeKey],
    queryFn: async () => {
      const res = await fetchTeamAnalytics(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load team analytics');
      return res.data;
    },
    staleTime: 90_000,
    enabled: section === 'team',
  });

  const progressQuery = useQuery({
    queryKey: ['admin-analytics-progress'],
    queryFn: async () => {
      const res = await fetchHatchAdminProgress();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load progress');
      return res.data;
    },
    staleTime: 90_000,
    enabled: section === 'team' || section === 'courses',
  });

  const membersQuery = useQuery({
    queryKey: ['admin-analytics-members'],
    queryFn: async () => {
      const res = await fetchAnalyticsSearchableMembers();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load members');
      return res.data.members ?? [];
    },
    staleTime: 120_000,
    enabled: section === 'team',
  });

  const flagsQuery = useQuery({
    queryKey: ['admin-analytics-rep-flags'],
    queryFn: async () => {
      const res = await fetchRepFlags();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load flags');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'team',
  });

  const cohortsQuery = useQuery({
    queryKey: ['admin-analytics-cohorts'],
    queryFn: async () => {
      const res = await fetchAdminCohorts();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load teams');
      return res.data.teams ?? [];
    },
    staleTime: 120_000,
    enabled: section === 'team' || section === 'courses',
  });

  const voiceQuery = useQuery({
    queryKey: ['admin-analytics-voice', rangeKey],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load voice analytics');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'voice',
  });

  const crmQuery = useQuery({
    queryKey: ['admin-analytics-crm', rangeKey],
    queryFn: async () => {
      const res = await fetchCrmIntegrationsAnalytics(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load CRM analytics');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'crm',
  });

  const gapsQuery = useQuery({
    queryKey: ['admin-analytics-onboarding-section'],
    queryFn: async () => {
      const res = await fetchOnboardingSection();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load onboarding analytics');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'onboarding',
  });

  const coursesSectionQuery = useQuery({
    queryKey: ['admin-analytics-courses-section', rangeKey, selectedTeamId],
    queryFn: async () => {
      const res = await fetchCoursesSection(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load courses analytics');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
    enabled: section === 'courses',
  });

  const managerBriefQuery = useQuery({
    queryKey: ['admin-analytics-manager-brief', rangeKey, selectedTeamId],
    queryFn: async () => {
      const res = await fetchManagerBrief(dateRange, selectedTeamId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load manager brief');
      return mapManagerBriefFromApi(res.data);
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
    enabled: section === 'team',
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
    staleTime: 60_000,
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

  const sectionLoading =
    (section === 'team' &&
      (overviewQuery.isPending || progressQuery.isPending || flagsQuery.isPending || managerBriefQuery.isPending)) ||
    (section === 'courses' && coursesSectionQuery.isPending) ||
    (section === 'voice' && voiceQuery.isPending) ||
    (section === 'crm' && crmQuery.isPending) ||
    (section === 'onboarding' && gapsQuery.isPending);

  const sectionError =
    (section === 'team' && (overviewQuery.error || progressQuery.error || flagsQuery.error)) ||
    (section === 'courses' && coursesSectionQuery.error) ||
    (section === 'voice' && voiceQuery.error) ||
    (section === 'crm' && crmQuery.error) ||
    (section === 'onboarding' && gapsQuery.error) ||
    null;

  const showDateRange = section !== 'onboarding';

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Analytics
            </p>
            <h1 className="mt-1.5 text-[clamp(1.45rem,2.4vw,1.7rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
              {sectionMeta?.label ?? 'Analytics'}
            </h1>
            <p className="mt-2 max-w-[54ch] text-[13px] leading-[1.55] text-[color:var(--t2)]">
              {sectionMeta?.blurb ?? 'Org metrics for coaching, curriculum, calls, integrations, and DNA.'}
            </p>
          </div>

          <AdminAnalyticsToolbar>
            <div className="relative z-30 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:flex xl:flex-wrap xl:items-end">
                <AdminToolbarField label="View" className="sm:min-w-[14rem] sm:max-w-[18rem]">
                  <Select value={section} onValueChange={(v) => handleSectionChange(v as AdminAnalyticsSection)}>
                    <SelectTrigger className={cn(A_FOCUS, SELECT_TRIGGER_COMPACT)} aria-label="Analytics section">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ADMIN_ANALYTICS_SECTIONS.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </AdminToolbarField>
                {section === 'team' ? (
                  <AdminToolbarField label="Team" className="sm:min-w-[14rem] sm:max-w-[18rem]">
                    <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                      <SelectTrigger className={cn(A_FOCUS, SELECT_TRIGGER_COMPACT)} aria-label="Team">
                        <SelectValue placeholder="All teams" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_TEAMS_ID}>All teams</SelectItem>
                        {(cohortsQuery.data ?? []).map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </AdminToolbarField>
                ) : null}
              </div>
              {showDateRange ? (
                <AdminToolbarField label="Period" className="min-w-0 xl:shrink-0">
                  <div className="-mx-1 overflow-x-auto px-1 pb-0.5">
                    <AnalyticsDateRangeControl value={dateRange} onChange={setDateRange} />
                  </div>
                </AdminToolbarField>
              ) : null}
            </div>
          </AdminAnalyticsToolbar>
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${section}:${selectedTeamId}:${rangeKey}:${sectionLoading ? 'load' : 'ready'}`}
            className="mt-6 space-y-6"
            {...PANEL_MOTION}
          >
            {sectionError ? (
              <section className={cn(ENTERPRISE_SURFACE_PANEL, 'p-8 text-center sm:p-10')}>
                <p className="text-[15px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
                  Could not load this view
                </p>
                <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] leading-[1.55] text-[color:var(--t2)]">
                  {(sectionError as Error).message ?? 'Please try again.'}
                </p>
              </section>
            ) : sectionLoading ? (
              <AdminAnalyticsSkeleton />
            ) : (
              <>
                {sectionInsight ? <AdminInsightsPanel insight={sectionInsight} /> : null}
                {section === 'team' ? (
                  <TeamAnalyticsSection
                    reps={reps}
                    heatmap={scopedHeatmap}
                    completion={completion}
                    flaggedIds={flaggedIds}
                    teamFiltered={teamFiltered}
                    dateRange={dateRange}
                    managerBrief={managerBriefQuery.data ?? null}
                  />
                ) : section === 'courses' && coursesSectionQuery.data ? (
                  <CoursesAnalyticsSection
                    sectionData={coursesSectionQuery.data}
                    dateRange={dateRange}
                  />
                ) : section === 'voice' && voiceQuery.data ? (
                  <VoiceLiveAnalyticsSection data={voiceQuery.data} dateRange={dateRange} />
                ) : section === 'crm' && crmQuery.data ? (
                  <CrmIntegrationsAnalyticsSection data={crmQuery.data} dateRange={dateRange} />
                ) : section === 'onboarding' && gapsQuery.data ? (
                  <OnboardingDnaAnalyticsSection sectionData={gapsQuery.data} />
                ) : (
                  <AdminAnalyticsSkeleton />
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
