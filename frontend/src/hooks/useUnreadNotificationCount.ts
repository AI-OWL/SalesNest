'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/authFetch';
import { NOTIFICATION_POLL_EVENT } from '@/lib/notifications/inboxEvents';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
import { loadLibraryCourseJob } from '@/lib/library/libraryCourseGenerationJob';

/** React Query cache key — invalidate or setData when inbox changes. */
export const notificationsUnreadCountQueryKey = ['notifications', 'unread-count'] as const;

const POLL_MS = 30_000;
const POLL_MS_DURING_LIBRARY_GEN = 120_000;

export function useNotificationsUnreadCountQuery(enabled = true) {
  const authReady = useAuthReadyForApi();
  const queryEnabled = enabled && authReady;

  const query = useQuery({
    queryKey: notificationsUnreadCountQueryKey,
    queryFn: async () => {
      const { data, error } = await api.get<{ count: number }>('/api/notifications/unread-count');
      if (error || data == null || typeof data.count !== 'number') return 0;
      return data.count;
    },
    enabled: queryEnabled,
    staleTime: 30_000,
    refetchInterval: queryEnabled
      ? () => (loadLibraryCourseJob() ? POLL_MS_DURING_LIBRARY_GEN : POLL_MS)
      : false,
    refetchOnWindowFocus: queryEnabled,
  });

  useEffect(() => {
    if (!queryEnabled) return;
    const onPoll = () => {
      void query.refetch();
    };
    window.addEventListener(NOTIFICATION_POLL_EVENT, onPoll);
    return () => window.removeEventListener(NOTIFICATION_POLL_EVENT, onPoll);
  }, [queryEnabled, query]);

  return query;
}

/** Numeric unread count for bell badges and inbox sync. */
export function useUnreadNotificationCount(enabled = true) {
  const { data } = useNotificationsUnreadCountQuery(enabled);
  return data ?? 0;
}

export function setNotificationsUnreadCountCache(queryClient: QueryClient, count: number) {
  queryClient.setQueryData(notificationsUnreadCountQueryKey, count);
}

export function invalidateNotificationsUnreadCount(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
}
