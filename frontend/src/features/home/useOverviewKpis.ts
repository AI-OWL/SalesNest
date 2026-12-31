'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HATCH_ENROLLMENTS_CHANGED_EVENT } from '@/features/home/repHomeEnrollmentInvalidation';
import type { SkillKey } from '@/features/training/skillFilter';
import { api, type AuthFetchResult } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { supabase } from '@/lib/supabase/client';
import { useAuthStore } from '@/store/authStore';

export type RepOverviewKpis = {
  window_days: number;
  practice_score: number | null;
  practice_sessions: number;
  delta_vs_prior: number | null;
  sparkline_points: { at: string; score: number }[];
  weekly_completed: number;
  weekly_goal: number | null;
  weakest_skill: string | null;
  weakest_skill_key: SkillKey | null;
  weakest_skill_score: number | null;
  focus_tip: string | null;
  focus_tip_pending: boolean;
  training_completed: number;
  training_total: number;
  active_course_name: string | null;
  last_updated_at: string | null;
};

const KEY = 'rep-overview-kpis';
let channelSeq = 0;

// rep_kpi_changes covers scores, real calls, module progress, and new AI tips.
const WATCHED = [
  ['training_sessions', 'user_id'],
  ['hatch_enrollments', 'user_id'],
  ['rep_kpi_changes', 'rep_id'],
] as const;

async function unwrap<T>(req: Promise<AuthFetchResult<T>>): Promise<T> {
  const res = await req;
  if (res.error || !res.data) throw new Error(res.error || `Empty response (status ${res.status})`);
  return res.data;
}

export function useOverviewKpis(range: '7d' | '14d' | '30d' | '90d' = '7d') {
  const client = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let joined = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One finished session writes several rows; refetch once for the burst.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void client.invalidateQueries({ queryKey: [KEY, userId] }), 500);
    };
    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, refresh);

    // A unique topic avoids reusing a channel that is still closing after a remount.
    const channel = supabase.channel(`rep-overview:${userId}:${++channelSeq}`);
    for (const [table, column] of WATCHED) {
      for (const event of ['INSERT', 'UPDATE'] as const) {
        channel.on(
          'postgres_changes',
          { event, schema: 'public', table, filter: `${column}=eq.${userId}` },
          refresh,
        );
      }
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (stopped || !data.session) return; // local dev auth has no Realtime
      channel.subscribe((status) => {
        if (stopped) return;
        setLive(status === 'SUBSCRIBED');
        if (status !== 'SUBSCRIBED') return;
        if (joined) refresh(); // catch up on anything missed while disconnected
        joined = true;
      });
    });

    return () => {
      stopped = true;
      clearTimeout(timer);
      setLive(false);
      window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, refresh);
      void supabase.removeChannel(channel);
    };
  }, [client, userId]);

  return useQuery({
    queryKey: [KEY, userId, readActiveUnitId(), range],
    queryFn: ({ signal }) => unwrap(api.get<RepOverviewKpis>(`/api/overview/kpis?window=${range}`, { signal })),
    enabled: Boolean(userId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    // Polling covers deletes and dropped connections.
    refetchInterval: (q) => (q.state.data?.focus_tip_pending ? 3_000 : live ? 120_000 : 30_000),
    retry: 1,
  });
}

export function useSetWeeklyGoal(onSaved: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (goal: number) =>
      unwrap(api.put<{ weekly_goal: number }>('/api/overview/weekly-goal', { weekly_goal: goal })),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [KEY] });
      onSaved();
    },
  });
}
