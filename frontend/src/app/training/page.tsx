'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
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
import { Sparkles } from 'lucide-react';

export default function PracticeHubPage() {
  const router = useRouter();
  const { user, role, initialized: authInitialized } = useAuthStore();
  const { summary, initialize, initialized } = useGamificationStore();

  useEffect(() => {
    if (user && !initialized) void initialize();
  }, [user, initialized, initialize]);

  useEffect(() => {
    if (!role) return;
    if (role !== 'salesrep') router.replace(defaultAppHomeForRole(role));
  }, [role, router]);

  const { data: dashboardSessions = [] } = useQuery({
    queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, user?.id],
    queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
    enabled: Boolean(user?.id) && authInitialized && role === 'salesrep',
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  const coachPlan = useMemo(
    () => buildTrainingCoachPlan(dashboardSessions, summary),
    [dashboardSessions, summary],
  );

  if (!authInitialized || role !== 'salesrep') {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex min-h-[50vh] items-center justify-center text-sm text-[color:var(--t3)]">
            {!authInitialized ? 'Loading…' : 'Redirecting…'}
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="sn-dashboard-readable min-h-0 flex-1 bg-[color:var(--bg)] text-[color:var(--t1)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className="mx-auto w-full max-w-[min(100%,92rem)] space-y-8 px-10 pb-20 pt-7">

            {/* ── Header ─────────────────────────────────────────────────── */}
            <header className="flex flex-col gap-4 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                  Training Hub
                </p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  Practice
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  Voice reps with AI buyers — start from a scenario or describe your own.
                </p>
              </div>

              {/* Coach nudge — inline right, no heavy box */}
              {coachPlan.headline && (
                <div className="flex items-start gap-3 rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-4 py-3 sm:max-w-xs">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--blue)]">
                      Suggested next
                    </p>
                    <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[color:var(--t1)]">
                      {coachPlan.headline}
                    </p>
                    {coachPlan.subline && (
                      <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--t2)]">
                        {coachPlan.subline}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </header>

            <TrainingHubBrowse coachPreset={coachPlan.coachPreset} />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}