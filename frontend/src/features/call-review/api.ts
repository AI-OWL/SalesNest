import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HUDDLE_KEY } from '@/components/overview/morningHuddleApi';
import { api, type AuthFetchResult } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';

export type CallRow = {
  session_id: string;
  client_name: string | null;
  rep_id: string | null;
  rep_name: string;
  source: string;
  occurred_at: string;
  duration_seconds: number | null;
  score: number | null;
  delivery: string | null;
  delivery_score: number | null;
  objection: string | null;
  objection_overcome: boolean | null;
  flag_reason: string | null;
  reviewed: boolean;
  assigned_scenario_id: string | null;
};

export type CallList = {
  items: CallRow[];
  page: number;
  page_size: number;
  total: number;
  flagged_count: number;
  avg_practice: number | null;
  avg_call: number | null;
};

export type CallDetail = CallRow & {
  summary: string | null;
  focus: string | null;
  rubric: { key: string; label: string; score: number; insight: string | null }[];
  excerpts: { speaker: 'rep' | 'customer'; text: string; note: string | null; better: string | null }[];
  can_assign: boolean;
};

export type DealStatus = 'at_risk' | 'going_cold' | 'on_track';

export type Deal = {
  id: string;
  session_id: string;
  client_name: string;
  topic: string | null;
  rep_name: string;
  status: DealStatus;
  last_contact_at: string;
  call_count: number;
  score: number | null;
  assessment: string;
  next_step: string | null;
  timeline: { label: string; tone: 'good' | 'mixed' | 'poor'; at: string | null }[];
  quotes: { text: string; source: string; at: string; overcome: boolean | null }[];
  warmup_prompt: string;
  can_assign: boolean;
  assigned_scenario_id: string | null;
};

type NavCounts = { flagged_calls: number; deals_at_risk: number; overdue_roleplays: number };

const BASE = '/api/v1/manager/call-review';
const KEY = 'call-review';

export async function unwrap<T>(req: Promise<AuthFetchResult<T>>): Promise<T> {
  const res = await req;
  if (res.error || !res.data) {
    throw new Error(res.status && res.error ? res.error : "Couldn't reach the server. Try again.");
  }
  return res.data;
}

function useReviewQuery<T>(path: string | null, enabled = true, refetchInterval?: number) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: [KEY, userId, readActiveUnitId(), path],
    queryFn: () => unwrap(api.get<T>(`${BASE}${path}`)),
    enabled: Boolean(userId && path && enabled),
    placeholderData: path?.startsWith('/calls?') ? keepPreviousData : undefined,
    staleTime: 30_000,
    refetchInterval,
    refetchOnWindowFocus: Boolean(refetchInterval),
    retry: 1,
  });
}

export function useCalls(opts: { range: string; flagged: boolean; page: number; teamId: string | null }) {
  const qs = new URLSearchParams(opts.range);
  qs.set('page', String(opts.page));
  if (opts.flagged) qs.set('flagged', 'true');
  if (opts.teamId) qs.set('team_id', opts.teamId);
  return useReviewQuery<CallList>(`/calls?${qs}`);
}

export const useCall = (id: string | null) => useReviewQuery<CallDetail>(id ? `/calls/${encodeURIComponent(id)}` : null);
export const useDeals = () => useReviewQuery<{ items: Deal[]; window_days: number }>('/deals');
export const useNavCounts = (enabled: boolean) => useReviewQuery<NavCounts>('/nav-counts', enabled, 120_000);

/** Assign a replay of the call to its rep, or mark it reviewed. */
export function useCallAction(onDone: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, repName, assign }: { id: string; repName: string; assign: boolean }) => {
      const url = `${BASE}/calls/${encodeURIComponent(id)}`;
      if (!assign) {
        await unwrap(api.post(`${url}/review`));
        return 'Marked as reviewed';
      }
      const res = await unwrap(api.post<{ assigned_count: number; message: string }>(`${url}/assign`));
      return res.assigned_count ? `Roleplay assigned to ${repName}` : res.message;
    },
    onSuccess: async (message) => {
      onDone(message);
      void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] });
      void queryClient.invalidateQueries({ queryKey: [HUDDLE_KEY] });
      await queryClient.invalidateQueries({ queryKey: [KEY] });
    },
  });
}
