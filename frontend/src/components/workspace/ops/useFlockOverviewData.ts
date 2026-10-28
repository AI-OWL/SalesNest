'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { listDrops, newsPage, type Drop, type NewsItem } from '@/features/deal-feed/api';
import type { OpsActivityItem } from './useWorkspaceOpsData';

const MENTION_TYPES = new Set([
  'flock.mention',
  'drop.tagged',
  'reply.on_your_drop',
  'flock.reply',
  'flock.comment',
  'flock.like',
  'flock.share',
]);

/** Flock panel data for any signed-in user (feed, news and notifications are not admin-gated). */
export function useFlockOverviewData() {
  const { user, initialized } = useAuthStore();
  const userId = user?.id ?? null;

  const query = useQuery({
    queryKey: ['flock-overview', userId],
    queryFn: async () => {
      const [feed, news, notifsRes] = await Promise.all([
        listDrops(undefined, undefined, 'floor').catch(() => ({ drops: [] as Drop[] })),
        newsPage('all', undefined, 20).catch(() => ({ items: [] as NewsItem[] })),
        api
          .get<{ notifications: OpsActivityItem[] }>('/api/notifications?page=1&limit=40&filter=all')
          .catch(() => ({ data: null, error: 'failed' as string | null })),
      ]);
      const drops = feed.drops ?? [];
      const notifications = notifsRes.data?.notifications ?? [];
      return {
        drops,
        news: news.items ?? [],
        mentionDrops: userId
          ? drops.filter((d) => (d.mentions ?? []).some((m) => m.user_id === userId))
          : [],
        mentionNotifications: notifications.filter((n) =>
          MENTION_TYPES.has(String(n.type || '').toLowerCase()),
        ),
      };
    },
    enabled: Boolean(userId && initialized),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  return {
    drops: query.data?.drops ?? [],
    news: query.data?.news ?? [],
    mentionDrops: query.data?.mentionDrops ?? [],
    mentionNotifications: query.data?.mentionNotifications ?? [],
    loading: query.isLoading,
  };
}
