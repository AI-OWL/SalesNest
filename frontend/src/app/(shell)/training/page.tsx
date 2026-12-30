'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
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
import { QUIET_BTN } from '@/components/overview/huddleUi';
import { useAuthRole, useAuthRoleReady } from '@/lib/auth/useAuthRole';

export default function PracticeHubPage() {
  const router = useRouter();
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);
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
        <RouteMorphLoading label="Loading Role Play & Practice" variant="embedded" />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full">
        <RepPageHeader
          roleLabel={role === 'admin' ? 'Sales Coaching' : 'Training'}
          pageTitle="Role Play & Practice"
          subtitle={
            role === 'admin'
              ? 'Voice scenarios built from your Company DNA and real calls. Practice them or assign them to your team.'
              : 'Practice customer conversations with realistic scenarios, or create your own.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link href={analyticsHref} className={`${QUIET_BTN} h-9`}>
                <BarChart3 className="size-4 shrink-0" aria-hidden />
                Analytics
              </Link>
              <Link href="/training/analyze" className={`${QUIET_BTN} h-9`}>
                <FileText className="size-4 shrink-0" aria-hidden />
                Analyze a real call
              </Link>
              <div ref={setActionsSlot} className="contents" />
            </div>
          }
        />
        <Suspense fallback={null}>
          <TrainingHubBrowse
            coachPreset={coachPlan.coachPreset}
            prioritySessionName={coachPlan.prioritySessionName}
            actionsSlot={actionsSlot}
          />
        </Suspense>
      </div>
    </HatchLearnDashboardShell>
  );
}
