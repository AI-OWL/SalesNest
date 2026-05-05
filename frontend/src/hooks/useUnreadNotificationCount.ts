'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/authFetch';

/** React Query cache key — invalidate or setData when inbox changes. */
export const notificationsUnreadCountQueryKey = ['notifications', 'unread-count'] as const;

export function useNotificationsUnreadCountQuery(enabled = true) {
  return useQuery({
    queryKey: notificationsUnreadCountQueryKey,
    queryFn: async () => {
      const { data, error } = await api.get<{ count: number }>('/api/notifications/unread-count');
      if (error || data == null || typeof data.count !== 'number') return 0;
      return data.count;
    },
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Numeric unread count for compact consumers (e.g. sidebar). */
export function useUnreadNotificationCount(enabled = true) {
  const { data } = useNotificationsUnreadCountQuery(enabled);
  return data ?? 0;
}

/** Updates sidebar badge immediately (e.g. mock inbox or after mark-read). */
export function setNotificationsUnreadCountCache(queryClient: QueryClient, count: number) {
  queryClient.setQueryData(notificationsUnreadCountQueryKey, count);
}

export function invalidateNotificationsUnreadCount(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
}
