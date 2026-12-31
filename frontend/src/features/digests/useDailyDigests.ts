'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { needsMigration } from '@/features/admin-portal/api';
import { unwrap } from '@/features/call-review/api';
import { api } from '@/lib/api/authFetch';
import { readActiveUnitId } from '@/lib/auth/roles';
import { supabase } from '@/lib/supabase/client';
import { useAuthStore } from '@/store/authStore';

export type Cadence = 'morning' | 'evening';
export type Channel = 'in_app' | 'slack' | 'email';
type RoleScope = 'rep' | 'manager' | 'admin';

export type DigestItem = {
  source_type: string;
  source_id: string;
  occurred_at: string | null;
  title: string;
  detail: string | null;
  href: string | null;
  score: number | null;
  action: string | null;
};

export type DigestSection = {
  key: string;
  title: string;
  headline: string | null;
  count: number;
  items: DigestItem[];
  href: string | null;
  range_start: string | null;
  range_end: string | null;
};

export type DigestDelivery = {
  channel: Channel;
  status: 'sent' | 'failed';
  external_ref: string | null;
  error_message: string | null;
  sent_at: string;
};

export type Digest = {
  id: string;
  org_id: string;
  user_id: string | null;
  role_scope: RoleScope;
  cadence: Cadence;
  digest_date: string;
  window_start: string;
  window_end: string;
  status: 'generating' | 'ready' | 'delivered' | 'failed';
  metrics: Record<string, number | null>;
  sections: DigestSection[];
  model_used: string | null;
  error_message: string | null;
  created_at: string;
  delivered_at: string | null;
  deliveries: DigestDelivery[];
};

type Latest = { digest: Digest | null; today: string; can_force: boolean };

export type ScheduleUpdate = {
  timezone: string;
  run_hour: number;
  channels: Channel[];
  slack_channel_id: string | null;
  enabled: boolean;
};

export type Schedule = ScheduleUpdate & {
  id: string;
  org_id: string;
  user_id: string | null;
  role_scope: RoleScope;
  cadence: Cadence;
  updated_at: string;
};

export type ScheduleList = {
  schedules: Schedule[];
  email_available: boolean;
  slack_available: boolean;
  slack_target: 'channel' | 'webhook' | 'dm';
};

const KEY = 'daily-digests';
const BASE = '/api/digests';
let seq = 0;

const retry = (n: number, e: Error) => n < 1 && !needsMigration(e);

export function useDailyDigests(cadence: Cadence, withHistory = false) {
  const client = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = [KEY, userId, readActiveUnitId()];
  const [live, setLive] = useState(false);

  const get = <T,>(path: string, signal: AbortSignal) => unwrap(api.get<T>(`${BASE}${path}`, { signal }));

  const latestKey = [...scope, 'latest', cadence];
  const latest = useQuery({
    queryKey: latestKey,
    queryFn: ({ signal }) => get<Latest>(`/latest?cadence=${cadence}`, signal),
    enabled: Boolean(userId),
    refetchOnWindowFocus: true,
    // Polling covers dropped connections, and deliveries that all failed (no digest row changes then).
    refetchInterval: (q) =>
      needsMigration(q.state.error) ? false : q.state.data?.digest?.status === 'generating' ? 3_000 : live ? 120_000 : 30_000,
    retry,
  });

  const schedules = useQuery({
    queryKey: [...scope, 'schedules'],
    queryFn: ({ signal }) => get<ScheduleList>('/schedules', signal),
    enabled: Boolean(userId),
    retry,
  });

  const history = useQuery({
    queryKey: [...scope, 'history'],
    queryFn: ({ signal }) => get<Digest[]>('?limit=14', signal),
    enabled: Boolean(userId) && withHistory,
    retry,
  });

  // Schedules always exist once read, so their org id is known before the first digest.
  const orgId = schedules.data?.schedules[0]?.org_id ?? latest.data?.digest?.org_id;

  useEffect(() => {
    if (!userId || !orgId) return;
    let stopped = false;
    let joined = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Realtime rows carry no content, so each change refetches through the API.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void client.invalidateQueries({ queryKey: [KEY, userId] }), 500);
    };
    const channel = supabase.channel(`digests:${orgId}:${++seq}`);
    for (const table of ['daily_digests', 'digest_schedules']) {
      for (const event of ['INSERT', 'UPDATE'] as const) {
        channel.on('postgres_changes', { event, schema: 'public', table, filter: `org_id=eq.${orgId}` }, refresh);
      }
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (stopped || !data.session) return; // local dev auth has no Realtime
      channel.subscribe((status) => {
        if (stopped) return;
        setLive(status === 'SUBSCRIBED');
        if (status !== 'SUBSCRIBED') return;
        if (joined) refresh();
        joined = true;
      });
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      setLive(false);
      void supabase.removeChannel(channel);
    };
  }, [client, userId, orgId]);

  const generate = useMutation({
    mutationFn: (body: { cadence: Cadence; force: boolean }) =>
      // Calendar lookup and AI writing can outlast the default timeout.
      unwrap(api.post<{ digest: Digest; created: boolean }>(`${BASE}/generate`, body, { timeoutMs: 90_000 })),
    onSuccess: ({ digest }) =>
      client.setQueryData<Latest>([...scope, 'latest', digest.cadence], (old) =>
        old ? { ...old, digest, today: digest.digest_date } : old,
      ),
    onSettled: () => client.invalidateQueries({ queryKey: scope }),
  });

  const save = useMutation({
    mutationFn: async (changes: { id: string; body: ScheduleUpdate }[]) => {
      for (const { id, body } of changes) await unwrap(api.put<Schedule>(`${BASE}/schedules/${id}`, body));
    },
    onSettled: () => client.invalidateQueries({ queryKey: scope }),
  });

  return { latest, schedules, history, generate, save };
}
