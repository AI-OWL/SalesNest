'use client';

import { Flame } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { mergeGamificationSummary } from '@/features/gamification/mergeGamificationSummary';

type SidebarRepProgressProps = {
  collapsed: boolean;
};

/**
 * Persistent XP + streak for sales reps — lives above the profile footer
 * so the home header stays focused on what to do next.
 */
export function SidebarRepProgress({ collapsed }: SidebarRepProgressProps) {
  const { user, initialized: authInitialized } = useAuthStore();
  const { summary: storeSummary } = useGamificationStore();

  const { data: trainingDash } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
  });

  const summary = mergeGamificationSummary(trainingDash?.gamification, storeSummary);
  const xp = summary?.xp_total ?? 0;
  const streak = summary?.streak_current ?? 0;

  if (collapsed) {
    return (
      <div
        className="mx-1.5 mb-2 flex flex-col items-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/70 px-1.5 py-2"
        title={`${streak}-day streak · ${xp.toLocaleString()} XP`}
      >
        <div className="flex flex-col items-center gap-0.5">
          <Flame className="size-3.5 text-orange-400/90" strokeWidth={2} aria-hidden />
          <span className="text-[11px] font-bold tabular-nums leading-none text-[color:var(--t1)]">
            {streak}
          </span>
        </div>
        <span className="text-[9px] font-semibold tabular-nums leading-none text-[color:var(--t2)]">
          {xp >= 1000 ? `${Math.round(xp / 1000)}k` : xp}
        </span>
      </div>
    );
  }

  return (
    <div className="mx-2 mb-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/70 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Flame className="size-4 shrink-0 text-orange-400/90" strokeWidth={2} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold tabular-nums leading-tight text-[color:var(--t1)]">
            {streak} {streak === 1 ? 'day' : 'days'}
          </p>
          <p className="text-[10px] font-medium text-[color:var(--t2)]">streak</p>
        </div>
        <div className="text-right">
          <p className="text-[12px] font-semibold tabular-nums leading-tight text-[color:var(--t1)]">
            {xp.toLocaleString()}
          </p>
          <p className="text-[10px] font-medium text-[color:var(--t2)]">XP</p>
        </div>
      </div>
    </div>
  );
}
