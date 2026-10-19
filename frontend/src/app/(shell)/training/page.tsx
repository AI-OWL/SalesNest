'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, ChevronRight, FileText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useIndustryContextStore } from '@/store/industryContextStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useGamificationStore } from '@/store/gamificationStore';
import {
  RECENT_TRAINING_SESSIONS_QUERY_PREFIX,
  RECENT_TRAINING_SESSIONS_STALE_MS,
  TRAINING_HUB_COACH_SESSIONS_LIMIT,
} from '@/features/training/dashboardQuery';
import { fetchDashboardRecentSessionItems } from '@/features/training/DashboardRecentSessions';
import { TrainingHubBrowse } from '@/features/training/TrainingHubBrowse';
import { buildTrainingCoachPlan } from '@/features/training/trainingCoachPlan';
import { resolveDashboardIndustryToHub } from '@/features/training/industryContextMapping';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { useAuthRole, useAuthRoleReady } from '@/lib/auth/useAuthRole';

export default function PracticeHubPage() {
  const router = useRouter();
  const { user, initialized: authInitialized } = useAuthStore();
  const role = useAuthRole();
  const roleReady = useAuthRoleReady();
  const { summary, initialize, initialized } = useGamificationStore();
  const activeIndustryContext = useIndustryContextStore((s) => s.activeContext);
  const profileHubId = resolveDashboardIndustryToHub(activeIndustryContext.id);

  useEffect(() => {
    if (user && !initialized) void initialize();
  }, [user, initialized, initialize]);

  useEffect(() => {
    if (!roleReady || !role) return;
    if (role !== 'salesrep' && role !== 'admin') router.replace(defaultAppHomeForRole(role));
  }, [role, roleReady, router]);

  const { data: dashboardSessions = [] } = useQuery({
    queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, user?.id],
    queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
    enabled: Boolean(user?.id) && authInitialized && roleReady && role === 'salesrep',
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  const coachPlan = useMemo(
    () => buildTrainingCoachPlan(dashboardSessions, summary, profileHubId),
    [dashboardSessions, summary, profileHubId],
  );

  if (!authInitialized || !roleReady || !role || (role !== 'salesrep' && role !== 'admin')) {
    return (
      <HatchLearnDashboardShell innerClassName="py-10">
        <RouteMorphLoading label="Loading Training Hub" variant="embedded" />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-8">
        <RepPageHeader
          roleLabel="Training"
          pageTitle="Training Hub"
          subtitle="Practice customer conversations with realistic scenarios, or create your own"
        />
        {role === 'admin' ? (
          <Link
            href="/analytics?section=voice"
            className="group flex items-center gap-4 rounded-2xl bg-[color:var(--s2)]/70 px-5 py-4 transition-colors hover:bg-[color:var(--s3)]"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
              <BarChart3 className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sn-base font-semibold text-[color:var(--t1)]">
                Training Hub analytics
              </span>
              <span className="mt-0.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
                Compare reps, pick a date range, or open your own scenario practice.
              </span>
            </span>
            <ChevronRight
              className="size-4 shrink-0 text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)]"
              aria-hidden
            />
          </Link>
        ) : null}
        <Link
          href="/training/analyze"
          className="group flex items-center gap-4 rounded-2xl bg-[color:var(--s2)]/70 px-5 py-4 transition-colors hover:bg-[color:var(--s3)]"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
            <FileText className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sn-base font-semibold text-[color:var(--t1)]">Analyze a real call</span>
            <span className="mt-0.5 block text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Upload a transcript and get the same review as a practice session.
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)]" aria-hidden />
        </Link>
        <TrainingHubBrowse
          coachPreset={coachPlan.coachPreset}
          prioritySessionName={coachPlan.prioritySessionName}
        />
      </div>
    </HatchLearnDashboardShell>
  );
}
