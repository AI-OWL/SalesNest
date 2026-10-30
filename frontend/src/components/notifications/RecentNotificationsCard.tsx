'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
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
import { InfoTip } from '@/features/home/RepOverviewCardShell';
import { repOverviewCopy } from '@/lib/branding/repOverviewCopy';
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

/** Visible rows per page — the rest page through Prev/Next. */
const PAGE_SIZE = 6;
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
  onEmptyStateChange,
  hideTimelineHeader = false,
}: {
  className?: string;
  source?: 'inbox' | 'platform';
  /** When the inbox is empty, show Training in progress (notification-style). */
  trainingFallback?: TrainingFallback;
  /** Fires with `true` once the fetch has resolved to zero real notifications (not loading, not errored). */
  onEmptyStateChange?: (isEmpty: boolean) => void;
  /** Parent section already shows title + (i) — hide the timeline duplicate header. */
  hideTimelineHeader?: boolean;
}) {
  if (source === 'platform') {
    return <PlatformActivityCard className={className} />;
  }
  return (
    <InboxActivityCard
      className={className}
      trainingFallback={trainingFallback}
      onEmptyStateChange={onEmptyStateChange}
      hideTimelineHeader={hideTimelineHeader}
    />
  );
}

function InboxActivityCard({
  className,
  trainingFallback,
  onEmptyStateChange,
  hideTimelineHeader = false,
}: {
  className?: string;
  trainingFallback?: TrainingFallback;
  onEmptyStateChange?: (isEmpty: boolean) => void;
  hideTimelineHeader?: boolean;
}) {
  const router = useRouter();
  const { initialized: authInitialized } = useAuthStore();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<InboxNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await api.get<{
      notifications: InboxNotification[];
      total: number;
    }>(`/api/notifications?page=1&limit=${FETCH_LIMIT}&filter=all`);
    setLoading(false);
    if (error || !data) {
      // A failed fetch is not "confirmed zero notifications" — don't let it
      // silently fall through to the Training-in-progress fallback below.
      setLoadError(true);
      return;
    }
    setLoadError(false);
    setItems(data.notifications ?? []);
  }, []);

  useEffect(() => {
    // Auth isn't ready on first paint — firing before then reads as "Not authenticated"
    // and renders the error state even though the user is signed in (see useFlockOverviewData,
    // which gates its fetch on auth init the same way).
    if (!authInitialized) return;
    void load();
  }, [load, authInitialized]);

  useEffect(() => {
    if (!authInitialized) return;
    const refresh = () => void load();
    window.addEventListener(NOTIFICATION_POLL_EVENT, refresh);
    return () => window.removeEventListener(NOTIFICATION_POLL_EVENT, refresh);
  }, [load, authInitialized]);

  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  useEffect(() => {
    onEmptyStateChange?.(!loading && !loadError && items.length === 0);
  }, [loading, loadError, items.length, onEmptyStateChange]);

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

  const showTrainingFallback = !loading && !loadError && items.length === 0 && Boolean(trainingFallback);

  return (
    <section
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-5',
        className,
      )}
    >
      {hideTimelineHeader ? (
        <div className="mb-3 flex min-w-0 shrink-0 items-center gap-1">
          <h3 className="text-base font-semibold tracking-tight text-[color:var(--t1)]">Recent activity</h3>
          <InfoTip label="About Recent activity">{repOverviewCopy.recentActivity}</InfoTip>
        </div>
      ) : null}
      {loadError ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center">
          <p className="text-sn-sm text-[color:var(--r)]">Couldn&apos;t load recent activity.</p>
          <button
            type="button"
            onClick={() => void load()}
            className="text-sn-xs font-medium text-[color:var(--blue)] underline-offset-2 hover:underline"
          >
            Try again
          </button>
        </div>
      ) : showTrainingFallback ? (
        <TrainingInProgressNotice
          embedded
          courses={trainingFallback!.courses}
          lowPassModules={trainingFallback!.lowPassModules}
          className="min-h-0 flex-1"
        />
      ) : (
        <ActivityTimeline
          embedded
          hideHeader={hideTimelineHeader}
          className="min-h-0 flex-1"
          title="Recent activity"
          description={repOverviewCopy.recentActivity}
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
