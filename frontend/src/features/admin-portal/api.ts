'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rawFetch, saveBlob } from '@/components/analytics/hub/api';
import type { UpcomingCalendarMeetingsResponse } from '@/features/call-capture/api';
import { unwrap } from '@/features/call-review/api';
import { api, authFetch } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { supabase } from '@/lib/supabase/client';
import { useAuthStore } from '@/store/authStore';
import type { AdminContext, Settings } from './types';

const BASE = '/api/admin';
const KEY = 'admin-portal';
const AI = { timeoutMs: 120_000 };

export function qs(params: Record<string, string | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const adminApi = {
  get: <T>(path: string, signal?: AbortSignal) => unwrap(api.get<T>(BASE + path, { signal })),
  post: <T = unknown>(path: string, body?: unknown) => unwrap(api.post<T>(BASE + path, body ?? {})),
  ai: <T>(path: string, body?: unknown) => unwrap(api.post<T>(BASE + path, body ?? {}, AI)),
  patch: <T = unknown>(path: string, body: unknown) => unwrap(api.patch<T>(BASE + path, body)),
  upload: <T = unknown>(path: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return unwrap(authFetch<T>(BASE + path, { method: 'POST', body, ...AI }));
  },
  del: <T = unknown>(path: string) => unwrap(api.delete<T>(BASE + path)),
};

// --- realtime ---

/** Which resources each published table feeds. call_scores arrive with their parent row's update. */
const WATCHED: Record<string, string[]> = {
  practice_sessions: ['coaching-moments', 'reports', 'playlists', 'roleplay', 'assignments'],
  real_calls: ['coaching-moments', 'reports', 'playlists', 'crm-preview'],
  drill_assignments: ['assignments'],
  team_members: ['playlists', 'context', 'visibility', 'coaching-moments', 'reports', 'crm-preview', 'assignments'],
  knowledge_connectors: ['calendar'],
  audit_logs: ['audit-logs', 'playlists', 'visibility', 'context', 'settings', 'roleplay', 'scorecards', 'knowledge'],
};

/** Revenue coaching tables. Their own channel, so a pending migration can't take the one above down. */
const REVENUE: Record<string, string[]> = {
  call_evaluations: ['coaching', 'deals'],
  review_queue_items: ['review-queue', 'deals', 'coaching'],
  deals: ['deals', 'review-queue', 'coaching'],
  integrations: ['integrations'],
  external_meetings: ['integrations', 'deals'],
  integration_webhook_events: ['integrations'],
  audit_logs: ['hiring', 'whisper', 'coaching', 'integrations'],
};

let live = false;
let seq = 0;
const listeners = new Set<() => void>();
const setLive = (v: boolean) => {
  live = v;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useIsLive = () => useSyncExternalStore(subscribe, () => live, () => false);

const resource = (path: string) => path.split(/[/?]/)[1];

/** Mounted once by AdminShell; every admin query below listens through the query cache. */
export function useAdminRealtime(orgId: string | undefined) {
  const client = useQueryClient();
  useEffect(() => {
    if (!orgId) return;
    let stopped = false;
    let joined = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const dirty = new Set<string>();
    const flush = () => {
      const hit = new Set(dirty);
      dirty.clear();
      void client.invalidateQueries({
        queryKey: [KEY],
        predicate: (q) => hit.has('*') || hit.has(resource(String(q.queryKey[3]))),
      });
    };
    // One finished call writes several rows; refetch once for the burst.
    const refresh = (names: string[]) => {
      names.forEach((n) => dirty.add(n));
      clearTimeout(timer);
      timer = setTimeout(flush, 600);
    };

    const watch = (topic: string, tables: Record<string, string[]>) => {
      const ch = supabase.channel(`${topic}:${orgId}:${++seq}`);
      for (const [table, names] of Object.entries(tables)) {
        // Postgres can't filter DELETE events, and these tables soft-delete.
        for (const event of ['INSERT', 'UPDATE'] as const) {
          ch.on('postgres_changes', { event, schema: 'public', table, filter: `org_id=eq.${orgId}` }, () => refresh(names));
        }
      }
      return ch;
    };
    const channel = watch('admin-portal', WATCHED);
    const revenue = watch('revenue', REVENUE);
    void supabase.auth.getSession().then(({ data }) => {
      if (stopped || !data.session) return; // local dev auth has no Realtime
      revenue.subscribe();
      channel.subscribe((status) => {
        if (stopped) return;
        setLive(status === 'SUBSCRIBED');
        if (status !== 'SUBSCRIBED') return;
        if (joined) refresh(['*']); // catch up on anything missed while disconnected
        joined = true;
      });
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      setLive(false);
      void supabase.removeChannel(channel);
      void supabase.removeChannel(revenue);
    };
  }, [client, orgId]);
}

// --- hooks ---

/** Matches the 503 detail in admin_portal/routes.py. */
export const needsMigration = (e: Error | null) => Boolean(e?.message.includes('migration hasn'));

export const adminKey = (userId: string | undefined, path: string | null) => [KEY, userId, readActiveUnitId(), path];

export function useAdminQuery<T>(path: string | null, opts: { keep?: boolean; poll?: boolean } = {}) {
  const userId = useAuthStore((s) => s.user?.id);
  const isLive = useIsLive();
  return useQuery({
    queryKey: adminKey(userId, path),
    queryFn: ({ signal }) => adminApi.get<T>(path!, signal),
    enabled: Boolean(userId && path),
    staleTime: 10_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    // Polling covers dropped connections and tables outside the publication.
    refetchInterval: (q) => (opts.poll === false || needsMigration(q.state.error) ? false : isLive ? 120_000 : 30_000),
    placeholderData: opts.keep ? keepPreviousData : undefined,
    retry: (n, e) => n < 1 && !needsMigration(e),
  });
}

export const useAdminContext = (enabled = true) => useAdminQuery<AdminContext>(enabled ? '/context' : null);
/** The shared calendar endpoint. Keyed under `calendar` so portal invalidation reaches it. */
export function useUpcomingMeetings() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: adminKey(userId, '/calendar'),
    queryFn: ({ signal }) => unwrap(api.get<UpcomingCalendarMeetingsResponse>('/api/call-capture/calendar/upcoming?days=14', { signal })),
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: 1,
  });
}

export const useSettings = () => useAdminQuery<Settings>('/settings');

export function useAdminMutation<V = void, R = unknown>(fn: (v: V) => Promise<R>, onDone?: (r: R, v: V) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r, v) => {
      await client.invalidateQueries({ queryKey: [KEY] });
      onDone?.(r, v);
    },
  });
}

export const useSaveSettings = (onDone?: () => void) =>
  useAdminMutation((body: Partial<Settings>) => adminApi.patch<Settings>('/settings', body), onDone);

// --- csv ---

export { saveBlob };

export async function downloadReportCsv(params: Record<string, string | null | undefined>, name: string) {
  const res = await rawFetch(`${BASE}/reports/export${qs(params)}`, 'text/csv');
  saveBlob(await res.blob(), `${name}-${new Date().toISOString().slice(0, 10)}.csv`);
}

/** Quotes cells and defuses spreadsheet formulas. */
export function toCsv(rows: (string | null)[][]) {
  const cell = (v: string | null) => {
    let s = v ?? '';
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
