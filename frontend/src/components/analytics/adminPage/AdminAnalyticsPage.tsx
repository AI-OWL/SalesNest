'use client';

import { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
import {
  AdminAnalyticsSkeleton,
  PANEL_MOTION,
  SELECT_TRIGGER,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { TeamAnalyticsSection } from '@/components/analytics/adminPage/TeamAnalyticsSection';
import { CoursesAnalyticsSection } from '@/components/analytics/adminPage/CoursesAnalyticsSection';
import { VoiceLiveAnalyticsSection } from '@/components/analytics/adminPage/VoiceLiveAnalyticsSection';
import { CrmIntegrationsAnalyticsSection } from '@/components/analytics/adminPage/CrmIntegrationsAnalyticsSection';
import { OnboardingDnaAnalyticsSection } from '@/components/analytics/adminPage/OnboardingDnaAnalyticsSection';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  fetchAdminCohorts,
  fetchAnalyticsOverview,
  fetchAnalyticsSearchableMembers,
  fetchCrmIntegrationsAnalytics,
  fetchHatchAdminProgress,
  fetchRagJobsSummary,
  fetchRepFlags,
  fetchTeamAnalytics,
  fetchVoiceLiveAnalytics,
} from '@/features/hatch-admin/api';
import { fetchProfileStrengthGaps } from '@/lib/api/companyDna';
import { fetchOrgTrainingReadiness } from '@/lib/api/orgReadiness';
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';
import {
  ADMIN_ANALYTICS_SECTIONS,
  ALL_TEAMS_ID,
  useAdminAnalyticsStore,
  type AdminAnalyticsSection,
} from '@/store/adminAnalyticsStore';

const RANGE = DEFAULT_ANALYTICS_DATE_RANGE;

export default function AdminAnalyticsPage() {
  const sectionRaw = useAdminAnalyticsStore((s) => s.section);
  const section = ADMIN_ANALYTICS_SECTIONS.some((s) => s.id === sectionRaw) ? sectionRaw : 'team';
  const selectedTeamId = useAdminAnalyticsStore((s) => s.selectedTeamId);
  const setSection = useAdminAnalyticsStore((s) => s.setSection);
  const setSelectedTeamId = useAdminAnalyticsStore((s) => s.setSelectedTeamId);

  const overviewQuery = useQuery({
    queryKey: ['admin-analytics-overview', RANGE],
    queryFn: async () => {
      const res = await fetchAnalyticsOverview(RANGE);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load overview');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
    enabled: section === 'team' || section === 'courses',
  });

  const teamAnalyticsQuery = useQuery({
    queryKey: ['admin-analytics-team', RANGE],
    queryFn: async () => {
      const res = await fetchTeamAnalytics(RANGE);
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
    enabled: section === 'team',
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
    queryKey: ['admin-analytics-voice', RANGE],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(RANGE);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load voice analytics');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'voice',
  });

  const crmQuery = useQuery({
    queryKey: ['admin-analytics-crm', RANGE],
    queryFn: async () => {
      const res = await fetchCrmIntegrationsAnalytics(RANGE);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load CRM analytics');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'crm',
  });

  const gapsQuery = useQuery({
    queryKey: ['admin-analytics-dna-gaps'],
    queryFn: async () => {
      const res = await fetchProfileStrengthGaps();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load DNA gaps');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'onboarding',
  });

  const readinessQuery = useQuery({
    queryKey: ['admin-analytics-org-readiness'],
    queryFn: fetchOrgTrainingReadiness,
    staleTime: 60_000,
    enabled: section === 'onboarding',
  });

  const ragQuery = useQuery({
    queryKey: ['admin-analytics-rag-jobs'],
    queryFn: async () => {
      const res = await fetchRagJobsSummary();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load RAG jobs');
      return res.data;
    },
    staleTime: 60_000,
    enabled: section === 'onboarding',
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
  const heatmap = overviewQuery.data?.heatmap ?? teamAnalyticsQuery.data?.heatmap ?? [];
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

  const sectionLoading =
    (section === 'team' &&
      (overviewQuery.isPending || progressQuery.isPending || flagsQuery.isPending)) ||
    (section === 'courses' && overviewQuery.isPending) ||
    (section === 'voice' && voiceQuery.isPending) ||
    (section === 'crm' && crmQuery.isPending) ||
    (section === 'onboarding' &&
      (gapsQuery.isPending || readinessQuery.isPending || ragQuery.isPending));

  const sectionError =
    (section === 'team' && (overviewQuery.error || progressQuery.error || flagsQuery.error)) ||
    (section === 'courses' && overviewQuery.error) ||
    (section === 'voice' && voiceQuery.error) ||
    (section === 'crm' && crmQuery.error) ||
    (section === 'onboarding' && (gapsQuery.error || ragQuery.error)) ||
    null;

  const heading = ADMIN_ANALYTICS_SECTIONS.find((s) => s.id === section)?.label ?? 'Analytics';
  const blurb =
    ADMIN_ANALYTICS_SECTIONS.find((s) => s.id === section)?.blurb ??
    'Org metrics for coaching, curriculum, calls, integrations, and DNA.';

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Analytics
              </p>
              <h1 className="mt-1.5 text-[clamp(1.45rem,2.4vw,1.7rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
                {heading}
              </h1>
              <p className="mt-2 max-w-[54ch] text-[13px] leading-[1.55] text-[color:var(--t2)]">{blurb}</p>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <Select value={section} onValueChange={(v) => setSection(v as AdminAnalyticsSection)}>
                <SelectTrigger className={cn(A_FOCUS, SELECT_TRIGGER)} aria-label="Analytics section">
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
              {section === 'team' || section === 'courses' ? (
                <Select value={selectedTeamId} onValueChange={setSelectedTeamId}>
                  <SelectTrigger className={cn(A_FOCUS, SELECT_TRIGGER, 'min-w-[11rem]')} aria-label="Team">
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
              ) : null}
            </div>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div key={`${section}:${selectedTeamId}:${sectionLoading ? 'load' : 'ready'}`} {...PANEL_MOTION}>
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
            ) : section === 'team' ? (
              <TeamAnalyticsSection
                reps={reps}
                heatmap={heatmap}
                completion={completion}
                flaggedIds={flaggedIds}
                teamFiltered={teamFiltered}
              />
            ) : section === 'courses' ? (
              <CoursesAnalyticsSection heatmap={heatmap} />
            ) : section === 'voice' && voiceQuery.data ? (
              <VoiceLiveAnalyticsSection data={voiceQuery.data} />
            ) : section === 'crm' && crmQuery.data ? (
              <CrmIntegrationsAnalyticsSection data={crmQuery.data} />
            ) : section === 'onboarding' ? (
              <OnboardingDnaAnalyticsSection
                gaps={gapsQuery.data ?? null}
                readiness={readinessQuery.data ?? null}
                ragJobsThisMonth={ragQuery.data?.rag_jobs_this_month ?? 0}
              />
            ) : (
              <AdminAnalyticsSkeleton />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
