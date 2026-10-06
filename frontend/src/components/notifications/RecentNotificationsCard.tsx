'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/authFetch';
import { ActivityNoticeCard, formatActivityAgo } from '@/components/ui/activity-notice-card';
import { filterNotificationsForRole } from '@/lib/notifications/roleFilter';
import {
  notificationActivityVisual,
  severityActivityVisual,
} from '@/lib/notifications/activityVisual';
import { dismissOpsNotification, readDismissedOpsNotifications } from '@/lib/notifications/opsDismiss';
import { useAuthStore } from '@/store/authStore';
import { requestNotificationsRefresh } from '@/lib/notifications/inboxEvents';
import {
  fetchPlatformNotifications,
  markPlatformNotificationRead,
} from '@/features/platform-ops/api/services';
import type { PlatformNotification } from '@/features/platform-ops/api/types';

type InboxNotification = {
  id: string;
  type: string;
  title: string;
  body?: string;
  action_url?: string;
  is_read: boolean;
  created_at: string;
};

const PAGE_SIZE = 4;

export function RecentNotificationsCard({
  className,
  source = 'inbox',
}: {
  className?: string;
  source?: 'inbox' | 'platform';
}) {
  if (source === 'platform') {
    return <PlatformActivityCard className={className} />;
  }
  return <InboxActivityCard className={className} />;
}

function InboxActivityCard({ className }: { className?: string }) {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [total, setTotal] = useState(0);

  const load = useCallback(
    async (nextPage: number) => {
      const { data, error } = await api.get<{
        notifications: InboxNotification[];
        total: number;
      }>(`/api/notifications?page=${nextPage}&limit=${PAGE_SIZE}&filter=all`);
      if (error || !data) {
        setItems([]);
        setTotal(0);
        return;
      }
      const rows = filterNotificationsForRole(data.notifications ?? [], role);
      setItems(rows);
      setTotal(data.total ?? rows.length);
    },
    [role],
  );

  useEffect(() => {
    void load(page);
  }, [load, page]);

  return (
    <ActivityNoticeCard
      className={className}
      title="Recent activity"
      viewAllHref="/notifications"
      pageSize={PAGE_SIZE}
      page={page}
      totalItems={total}
      onPageChange={setPage}
      serverPaged
      emptyTitle="All clear"
      emptySubtitle="No notifications yet."
      onDelete={async (id) => {
        const { error } = await api.delete(`/api/notifications/${id}`);
        if (error) throw new Error(error);
        requestNotificationsRefresh();
        const nextTotal = Math.max(0, total - 1);
        const lastPage = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
        const nextPage = Math.min(page, lastPage);
        if (nextPage !== page) setPage(nextPage);
        else await load(nextPage);
      }}
      items={items.map((item) => {
        const visual = notificationActivityVisual(item.type);
        return {
          id: item.id,
          title: item.title,
          subtitle: item.body,
          meta: formatActivityAgo(item.created_at),
          tone: visual.tone,
          icon: visual.icon,
          unread: !item.is_read,
          onSelect: () => {
            if (!item.is_read) void api.post(`/api/notifications/${item.id}/read`);
            if (item.action_url) router.push(item.action_url);
            else router.push('/notifications');
          },
        };
      })}
    />
  );
}

function PlatformActivityCard({ className }: { className?: string }) {
  const router = useRouter();
  const [items, setItems] = useState<PlatformNotification[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await fetchPlatformNotifications(100);
      const hidden = readDismissedOpsNotifications();
      setItems((data.items ?? []).filter((item) => !hidden.has(item.id)));
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ActivityNoticeCard
      className={className}
      title="Recent activity"
      viewAllHref="/ops/notifications"
      pageSize={PAGE_SIZE}
      emptyTitle="All clear"
      emptySubtitle="No platform alerts right now."
      onDelete={async (id) => {
        await markPlatformNotificationRead(id);
        dismissOpsNotification(id);
        setItems((current) => current.filter((item) => item.id !== id));
      }}
      items={items.map((item) => {
        const visual = severityActivityVisual(item.severity);
        const href = item.href || undefined;
        return {
          id: item.id,
          title: item.title,
          subtitle: item.body,
          meta: formatActivityAgo(item.created_at),
          tone: visual.tone,
          icon: visual.icon,
          unread: item.status === 'unread',
          onSelect: () => {
            if (item.status === 'unread') void markPlatformNotificationRead(item.id);
            if (href) router.push(href);
            else router.push('/ops/notifications');
          },
        };
      })}
    />
  );
}
