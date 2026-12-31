import { traceparent } from '@/lib/api/trace';
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HUDDLE_KEY } from '@/components/overview/morningHuddleApi';
import { unwrap } from '@/features/call-review/api';
import { api, getAuthToken, isTokenExpired } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';
import { filterParams } from './state';
import type {
  AnalyticsFilters,
  CoursesOut,
  CrmSyncOut,
  FilterOptionsOut,
  GroupBy,
  RealCallsOut,
  RepDetailOut,
  RepsOut,
  RevenueActivationOut,
  Tab,
  TeamsOut,
} from './types';

const BASE = '/api/v1/analytics';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
export const HUB_KEY = 'analytics-hub';

type TabData = {
  'revenue-activation': RevenueActivationOut;
  teams: TeamsOut;
  reps: RepsOut;
  'real-calls': RealCallsOut;
  courses: CoursesOut;
};

function useHubQuery<T>(path: string | null, live = true) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: [HUB_KEY, userId, readActiveUnitId(), path],
    queryFn: ({ signal }) => unwrap(api.get<T>(`${BASE}${path}`, { signal })),
    enabled: Boolean(userId && path),
    staleTime: 15_000,
    refetchInterval: live ? 30_000 : false,
    refetchOnWindowFocus: true,
    placeholderData: path?.startsWith('/real-calls') ? keepPreviousData : undefined,
    retry: 1,
  });
}

export function tabQuery(tab: Tab, f: AnalyticsFilters, groupBy: GroupBy | null, page?: number) {
  const q = filterParams(f);
  if (tab === 'teams' && groupBy) q.set('group_by', groupBy);
  if (tab === 'real-calls' && page) q.set('page', String(page));
  return q;
}

export const useTabData = <K extends Tab>(tab: K, f: AnalyticsFilters, groupBy: GroupBy | null = null, page?: number) =>
  useHubQuery<TabData[K]>(`/${tab}?${tabQuery(tab, f, groupBy, page)}`);

export const useRepDetail = (id: string | null, f: AnalyticsFilters) =>
  useHubQuery<RepDetailOut>(id ? `/reps/${id}?${filterParams(f)}` : null);

export const useFilterOptions = (rooftop: string | null) =>
  useHubQuery<FilterOptionsOut>(rooftop ? `/filters?rooftop_id=${rooftop}` : '/filters', false);

/** For bodies `api` can't carry: CSV and the event stream. */
export async function rawFetch(url: string, accept: string, signal?: AbortSignal) {
  let token = await getAuthToken();
  if (token && isTokenExpired(token)) token = (await useAuthStore.getState().forceRefreshToken()) || token;
  if (!token) throw new Error('Your session expired. Sign in again.');
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: accept, traceparent: traceparent() };
  const unit = readActiveUnitId();
  if (unit) headers['X-SalesNest-Unit-Id'] = unit;
  const res = await fetch(`${API_URL}${url}`, { headers, signal });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : "Couldn't reach the server. Try again.");
  }
  return res;
}

export async function downloadCsv(tab: Tab, f: AnalyticsFilters, groupBy: GroupBy | null) {
  const q = tabQuery(tab, f, groupBy);
  q.set('tab', tab);
  const blob = await (await rawFetch(`${BASE}/export?${q}`, 'text/csv')).blob();
  saveBlob(blob, `salesnest-${tab}-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Refetch as soon as the server reports new activity. Polling covers any gap. */
export function useLiveUpdates() {
  const client = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let ctrl: AbortController | null = null;
    let wake: (() => void) | null = null;
    const pause = (ms: number) =>
      new Promise<void>((r) => {
        const t = setTimeout(r, ms);
        wake = () => {
          clearTimeout(t);
          r();
        };
      });

    (async () => {
      let failures = 0;
      while (!stopped) {
        if (document.hidden) {
          await pause(60_000);
          continue;
        }
        ctrl = new AbortController();
        try {
          const res = await rawFetch(`${BASE}/stream`, 'text/event-stream', ctrl.signal);
          const reader = res.body?.pipeThrough(new TextDecoderStream()).getReader();
          if (!reader) throw new Error('No stream');
          let buf = '';
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += value;
            const events = buf.split('\n\n');
            buf = events.pop() ?? '';
            for (const e of events) {
              if (e.startsWith('event: ready')) {
                failures = 0;
                setLive(true);
              } else if (e.startsWith('event: invalidate')) {
                void client.invalidateQueries({ queryKey: [HUB_KEY] });
              }
            }
          }
        } catch {
          if (!ctrl.signal.aborted) failures += 1;
        }
        if (stopped) return;
        setLive(false);
        await pause(Math.min(60_000, 1000 * 2 ** failures));
      }
    })();

    const onVisibility = () => (document.hidden ? ctrl?.abort() : wake?.());
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      ctrl?.abort();
      wake?.();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [client, userId]);

  return live;
}

export function useAssignRoleplay(onDone: (message: string) => void, onFail: (message: string) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, repName }: { id: string; repName: string }) => {
      const res = await unwrap(api.post<{ assigned_count: number; message: string }>(`${BASE}/real-calls/${id}/roleplay`));
      return res.assigned_count ? `Roleplay assigned to ${repName}` : res.message;
    },
    onSuccess: async (message) => {
      onDone(message);
      for (const key of ['admin-overview-kpis', HUDDLE_KEY, 'call-review']) void client.invalidateQueries({ queryKey: [key] });
      await client.invalidateQueries({ queryKey: [HUB_KEY] });
    },
    onError: (e: Error) => onFail(e.message),
  });
}

export function useCrmSync(rooftop: string | null, onDone: (m: string) => void, onFail: (m: string) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(api.post<CrmSyncOut>(`${BASE}/crm-sync${rooftop ? `?rooftop_id=${rooftop}` : ''}`, undefined, { timeoutMs: 120_000 })),
    onSuccess: async ({ synced, attributed }) => {
      onDone(synced ? `Synced ${synced} deals, ${attributed} matched to reps` : 'No deals came back from your CRM');
      await client.invalidateQueries({ queryKey: [HUB_KEY] });
    },
    onError: (e: Error) => onFail(e.message),
  });
}
