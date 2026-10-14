'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/authFetch';
import { ActivityNoticeCard, formatActivityAgo } from '@/components/ui/activity-notice-card';
import {
  notificationActivityVisual,
  severityActivityVisual,
} from '@/lib/notifications/activityVisual';
import { dismissOpsNotification, readDismissedOpsNotifications } from '@/lib/notifications/opsDismiss';
import { NOTIFICATION_POLL_EVENT, requestNotificationsRefresh } from '@/lib/notifications/inboxEvents';
import { notificationHref, resolveAppHref } from '@/lib/notifications/notificationHref';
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
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const requestSeq = useRef(0);

  // The API already filters by role and dedupes before paging; filtering again here
  // left pages short and hid admin items while the client role was still loading.
  const load = useCallback(async (nextPage: number) => {
    const seq = ++requestSeq.current;
    const { data, error } = await api.get<{
      notifications: InboxNotification[];
      total: number;
    }>(`/api/notifications?page=${nextPage}&limit=${PAGE_SIZE}&filter=all`);
    if (seq !== requestSeq.current) return;
    setLoading(false);
    if (error || !data) return;
    const rows = data.notifications ?? [];
    setItems(rows);
    setTotal(data.total ?? rows.length);
  }, []);

  useEffect(() => {
    void load(page);
  }, [load, page]);

  useEffect(() => {
    const refresh = () => void load(page);
    window.addEventListener(NOTIFICATION_POLL_EVENT, refresh);
    return () => window.removeEventListener(NOTIFICATION_POLL_EVENT, refresh);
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
      loading={loading}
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
            if (!item.is_read) {
              setItems((current) => current.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)));
              void api.post(`/api/notifications/${item.id}/read`).then(() => requestNotificationsRefresh());
            }
            router.push(notificationHref(item) ?? '/notifications');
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
        const href = resolveAppHref(item.href);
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
