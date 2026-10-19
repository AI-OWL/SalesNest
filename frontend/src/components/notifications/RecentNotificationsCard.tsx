'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/authFetch';
import { ActivityTimeline } from '@/components/ui/timeline-3';
import { dismissOpsNotification, readDismissedOpsNotifications } from '@/lib/notifications/opsDismiss';
import { NOTIFICATION_POLL_EVENT, requestNotificationsRefresh } from '@/lib/notifications/inboxEvents';
import { notificationHref, resolveAppHref } from '@/lib/notifications/notificationHref';
import {
  groupTimelineEvents,
  mapNotificationToTimelineEvent,
} from '@/lib/notifications/activityTimeline';
import {
  fetchPlatformNotifications,
  markPlatformNotificationRead,
} from '@/features/platform-ops/api/services';
import type { PlatformNotification } from '@/features/platform-ops/api/types';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { TrainingInProgressNotice } from '@/components/workspace/ops/TrainingInProgressNotice';
import type { OpsCourseCard, OpsModuleCallout } from '@/components/workspace/ops/useWorkspaceOpsData';

type InboxNotification = {
  id: string;
  type: string;
  title: string;
  body?: string;
  action_url?: string;
  is_read: boolean;
  created_at: string;
};

/** Visible rows per page — keeps the card height aligned with Company Information. */
const PAGE_SIZE = 5;
/** Pull a larger window once; page client-side so Next/Prev is instant and reliable. */
const FETCH_LIMIT = 60;

export type TrainingFallback = {
  courses: OpsCourseCard[];
  lowPassModules?: OpsModuleCallout[];
};

export function RecentNotificationsCard({
  className,
  source = 'inbox',
  trainingFallback,
}: {
  className?: string;
  source?: 'inbox' | 'platform';
  /** When the inbox is empty, show Training in progress (notification-style). */
  trainingFallback?: TrainingFallback;
}) {
  if (source === 'platform') {
    return <PlatformActivityCard className={className} />;
  }
  return <InboxActivityCard className={className} trainingFallback={trainingFallback} />;
}

function InboxActivityCard({
  className,
  trainingFallback,
}: {
  className?: string;
  trainingFallback?: TrainingFallback;
}) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await api.get<{
      notifications: InboxNotification[];
      total: number;
    }>(`/api/notifications?page=1&limit=${FETCH_LIMIT}&filter=all`);
    setLoading(false);
    if (error || !data) return;
    setItems(data.notifications ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener(NOTIFICATION_POLL_EVENT, refresh);
    return () => window.removeEventListener(NOTIFICATION_POLL_EVENT, refresh);
  }, [load]);

  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return items.slice(start, start + PAGE_SIZE);
  }, [items, page]);

  const groups = useMemo(() => {
    const events = pageItems.map((item) =>
      mapNotificationToTimelineEvent(item, notificationHref(item) ?? '/notifications'),
    );
    return groupTimelineEvents(events);
  }, [pageItems]);

  const showTrainingFallback = !loading && items.length === 0 && Boolean(trainingFallback);

  return (
    <section
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-5',
        className,
      )}
    >
      {showTrainingFallback ? (
        <TrainingInProgressNotice
          embedded
          courses={trainingFallback!.courses}
          lowPassModules={trainingFallback!.lowPassModules}
          className="min-h-0 flex-1"
        />
      ) : (
        <ActivityTimeline
          embedded
          className="min-h-0 flex-1"
          title="Recent activity"
          description="Notifications, billing, reps, performance, and call alerts."
          groups={groups}
          updateCount={items.length}
          viewAllHref="/notifications"
          loading={loading}
          emptyTitle="All clear"
          emptySubtitle="No notifications yet."
          page={page}
          pageCount={pageCount}
          onPageChange={setPage}
          onEventSelect={(event) => {
            const item = items.find((row) => row.id === event.id);
            if (item && !item.is_read) {
              setItems((current) =>
                current.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)),
              );
              void api.post(`/api/notifications/${item.id}/read`).then(() => requestNotificationsRefresh());
            }
            router.push(event.href || '/notifications');
          }}
        />
      )}
    </section>
  );
}

function PlatformActivityCard({ className }: { className?: string }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PlatformNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchPlatformNotifications(100);
      const hidden = readDismissedOpsNotifications();
      setItems((data.items ?? []).filter((item) => !hidden.has(item.id)));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return items.slice(start, start + PAGE_SIZE);
  }, [items, page]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const groups = useMemo(() => {
    const events = pageItems.map((item) =>
      mapNotificationToTimelineEvent(
        {
          id: item.id,
          type: item.severity || 'system',
          title: item.title,
          body: item.body,
          created_at: item.created_at,
          action_url: item.href,
          is_read: item.status !== 'unread',
        },
        resolveAppHref(item.href) ?? '/ops/notifications',
      ),
    );
    return groupTimelineEvents(events);
  }, [pageItems]);

  return (
    <section
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-5',
        className,
      )}
    >
      <ActivityTimeline
        embedded
        className="min-h-0 flex-1"
        title="Recent activity"
        description="Platform alerts that need your attention."
        groups={groups}
        updateCount={items.length}
        viewAllHref="/ops/notifications"
        loading={loading}
        emptyTitle="All clear"
        emptySubtitle="No platform alerts right now."
        page={page}
        pageCount={pageCount}
        onPageChange={setPage}
        onEventSelect={(event) => {
          const item = items.find((row) => row.id === event.id);
          if (item?.status === 'unread') {
            void markPlatformNotificationRead(item.id);
            dismissOpsNotification(item.id);
          }
          router.push(event.href || '/ops/notifications');
        }}
      />
    </section>
  );
}
