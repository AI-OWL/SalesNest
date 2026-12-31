import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, type AuthFetchResult } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';
import type { InventoryUnitInput } from './inventoryCsv';

export type HuddleDrill = {
  scenario_id: string;
  title: string;
  duration_minutes: number;
  eligible_rep_count: number;
  lowest_skill_name: string | null;
  lowest_skill_score: number | null;
  already_assigned_today: boolean;
  assigned_rep_ids?: string[];
  goal?: string | null;
};

export type HuddleUnit = {
  unit_id: string;
  label: string;
  days_on_lot: number;
  spiff_bonus: number | null;
  walkaround_scenario_id: string | null;
  already_assigned_today: boolean;
  assigned_rep_ids?: string[];
};

export type HuddleDigest = {
  enabled: boolean;
  scheduled_at_iso: string | null;
  display_label: string;
  digest_time: string;
  timezone: string;
};

export type HuddleAction =
  | { kind: 'drill'; drill: HuddleDrill }
  | { kind: 'unit'; unit: HuddleUnit }
  | { kind: 'inventory' }
  | { kind: 'calls' };

type Page = { page: number; page_size: number; total: number };

export type MorningHuddle = Page & {
  recommended_drill: HuddleDrill;
  aging_unit_spotlight: HuddleUnit | null;
  flagged_calls: { count: number; review_url: string };
  next_digest: HuddleDigest;
  actions: HuddleAction[];
  reps?: { user_id: string; name: string }[];
};

export type FlaggedCall = {
  session_id: string;
  rep_name: string;
  client_name: string | null;
  reason: string;
  overall_score: number | null;
  occurred_at: string;
  can_assign: boolean;
};

type Assignment = { assigned_count: number; scenario_id: string; message: string };

export const HUDDLE_KEY = 'morning-huddle';
export const HUDDLE_PAGE_SIZE = 4;

function url(path = '', params: Record<string, string | number | null> = {}, range = '') {
  const qs = new URLSearchParams(range);
  for (const [k, v] of Object.entries(params)) if (v != null) qs.set(k, String(v));
  const query = qs.toString();
  return `/api/v1/manager/morning-huddle${path}${query ? `?${query}` : ''}`;
}

async function unwrap<T>(req: Promise<AuthFetchResult<T>>): Promise<T> {
  const res = await req;
  if (res.error || !res.data) {
    throw new Error(res.status && res.error ? res.error : "Couldn't reach the server. Try again.");
  }
  return res.data;
}

function useHuddleQuery<T>(path: string, teamId: string | null, page: number, pageSize: number, range: string) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: [HUDDLE_KEY, path, userId, readActiveUnitId(), teamId, range, page],
    queryFn: () => unwrap(api.get<T>(url(path, { team_id: teamId, page, page_size: pageSize }, range))),
    enabled: Boolean(userId),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnMount: true,
    retry: 1,
  });
}

// The API returns at most 13 actions, so one request serves both cards and pages locally.
export const useMorningHuddle = (teamId: string | null, range: string) =>
  useHuddleQuery<MorningHuddle>('', teamId, 1, 20, range);

export const useFlaggedCalls = (teamId: string | null, page: number, range: string) =>
  useHuddleQuery<Page & { items: FlaggedCall[] }>('/flagged-calls', teamId, page, 10, range);

export const huddleApi = {
  assignDrill: (scenarioId: string, teamId: string | null, repIds?: string[]) =>
    unwrap(
      api.post<Assignment>(url('/assign-drill', { team_id: teamId }), { scenario_id: scenarioId, rep_ids: repIds }),
    ),
  spotlightUnit: (unitId: string, teamId: string | null, repIds?: string[]) =>
    unwrap(api.post<Assignment>(url('/spotlight-unit', { team_id: teamId }), { unit_id: unitId, rep_ids: repIds })),
  assignCall: (id: string, range: string) =>
    unwrap(api.post<Assignment>(url(`/flagged-calls/${id}/assign`, {}, range))),
  reviewCall: (id: string, range: string) =>
    unwrap(api.post<{ reviewed: boolean }>(url(`/flagged-calls/${id}/review`, {}, range))),
  importInventory: (units: InventoryUnitInput[]) =>
    unwrap(api.post<{ imported: number }>(url('/inventory'), { units })),
  updateDigest: (enabled: boolean, digestTime: string) =>
    unwrap(api.put<HuddleDigest>(url('/digest'), { enabled, digest_time: digestTime })),
};

export const actionKey = (a: HuddleAction) =>
  a.kind === 'drill' ? a.drill.scenario_id : a.kind === 'unit' ? a.unit.unit_id : a.kind;
