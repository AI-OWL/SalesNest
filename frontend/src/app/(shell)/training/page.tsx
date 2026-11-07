'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, FileText } from 'lucide-react';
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
import { trainingPracticeHistoryPaths } from '@/features/training/trainingPracticeHistoryConfig';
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

  const analyticsHref = trainingPracticeHistoryPaths(role === 'admin' ? 'admin' : 'rep').analyticsHref;

  if (!authInitialized || !roleReady || !role || (role !== 'salesrep' && role !== 'admin')) {
    return (
      <HatchLearnDashboardShell innerClassName="py-10">
        <RouteMorphLoading label="Loading Role play" variant="embedded" />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-8">
        <RepPageHeader
          roleLabel="Training"
          pageTitle="Role play"
          subtitle="Practice customer conversations with realistic scenarios, or create your own"
          actions={
            <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
              <Link href={analyticsHref} className="btn-primary text-sn-xs font-semibold sm:text-sn-sm">
                <BarChart3 className="size-4 shrink-0" aria-hidden />
                Role play analytics
              </Link>
              <Link href="/training/analyze" className="btn-primary text-sn-xs font-semibold sm:text-sn-sm">
                <FileText className="size-4 shrink-0" aria-hidden />
                Analyze a real call
              </Link>
            </div>
          }
        />
        <TrainingHubBrowse
          coachPreset={coachPlan.coachPreset}
          prioritySessionName={coachPlan.prioritySessionName}
        />
      </div>
    </HatchLearnDashboardShell>
  );
}
