'use client';

/**
 * SalesNest Notifications Inbox — Apple-like density, shadcn tabs, sidebar unread sync.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ActivityNoticeCard, formatActivityAgo } from '@/components/ui/activity-notice-card';
import { notificationActivityVisual } from '@/lib/notifications/activityVisual';
import { notificationHref } from '@/lib/notifications/notificationHref';
import { isStaffRole } from '@/lib/auth/roles';
import { Info, CheckCheck, Settings } from 'lucide-react';
import {
  setNotificationsUnreadCountCache,
  notificationsUnreadCountQueryKey,
} from '@/hooks/useUnreadNotificationCount';
import {
  NOTIFICATION_POLL_EVENT,
  requestNotificationsRefresh,
} from '@/lib/notifications/inboxEvents';
import { useAuthStore } from '@/store/authStore';

interface Notification {
  id: string;
  type: string;
  title: string;
  body?: string;
  action_url?: string;
  action_label?: string;
  is_read: boolean;
  created_at: string;
  read_at?: string;
}

type InboxTab = 'all' | 'unread' | 'read';

const INBOX_POLL_MS = 15_000;
const PAGE_SIZE = 6;

function NotificationsLoadingState() {
  return <RouteMorphLoading label="Loading notifications" variant="embedded" />;
}

function UndoToast({
  message,
  onUndo,
  onDismiss,
}: {
  message: string;
  onUndo?: () => void;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  return (
    <div className="fixed bottom-6 left-1/2 z-50 flex max-w-[min(100vw-1.5rem,28rem)] -translate-x-1/2 items-center gap-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3 text-sm text-[color:var(--t1)] shadow-[0_8px_28px_rgba(0,0,0,0.35)] backdrop-blur-md">
      <span className="min-w-0 flex-1 font-medium leading-snug">{message}</span>
      {onUndo ? (
        <button
          type="button"
          onClick={onUndo}
          className="shrink-0 rounded-[10px] px-2 py-1 text-sm font-semibold text-[color:var(--t1)] transition-colors duration-200 hover:bg-white/[0.06]"
        >
          Undo
        </button>
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        className="flex size-8 shrink-0 items-center justify-center rounded-[10px] text-[color:var(--t2)] transition-colors duration-200 hover:bg-white/[0.06] hover:text-[color:var(--t1)]"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}

function computeApiFilter(inboxTab: InboxTab): string {
  if (inboxTab === 'unread') return 'unread';
  if (inboxTab === 'read') return 'read';
  return 'all';
}

function NotificationsContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [inboxTab, setInboxTab] = useState<InboxTab>('all');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [undoToast, setUndoToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const requestSeqRef = useRef(0);
  const role = useAuthStore((s) => s.role);

  const apiFilter = useMemo(() => computeApiFilter(inboxTab), [inboxTab]);

  const displayList = useMemo(() => notifications, [notifications]);

  const syncUnreadBadge = useCallback(
    (n: number) => {
      setNotificationsUnreadCountCache(queryClient, n);
    },
    [queryClient],
  );

  useEffect(() => {
    syncUnreadBadge(unreadCount);
  }, [unreadCount, syncUnreadBadge]);

  const fetchNotifications = useCallback(
    async (filter: string, pg: number, options?: { showLoader?: boolean }) => {
      const showLoader = options?.showLoader ?? !hasLoadedOnceRef.current;
      if (showLoader) setLoading(true);
      const seq = ++requestSeqRef.current;

      const { data, error } = await api.get<{
        notifications: Notification[];
        total: number;
        unread_count: number;
        has_more: boolean;
        counts?: Record<string, number>;
      }>(`/api/notifications?page=${pg}&limit=${PAGE_SIZE}&filter=${filter}`);
      // A poll for an older page/tab must not overwrite the one now on screen.
      if (seq !== requestSeqRef.current) return;

      if (error || !data) {
        if (showLoader || !hasLoadedOnceRef.current) {
          setFetchError(error ?? 'Could not load notifications');
          setNotifications([]);
          setTotalCount(0);
          setUnreadCount(0);
        }
      } else {
        setFetchError(null);
        // Role filtering and dedupe happen server-side before paging.
        const live = (data.notifications ?? []).map((n) => ({ ...n, is_read: n.is_read === true }));
        setNotifications(live);
        setTotalCount(data.total ?? live.length);
        setUnreadCount(typeof data.unread_count === 'number' ? data.unread_count : 0);
        hasLoadedOnceRef.current = true;
      }

      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    setPage(1);
    void fetchNotifications(apiFilter, 1, { showLoader: !hasLoadedOnceRef.current });
  }, [apiFilter, fetchNotifications]);

  useEffect(() => {
    const refreshSilently = () => {
      void fetchNotifications(apiFilter, page);
    };
    const intervalId = window.setInterval(refreshSilently, INBOX_POLL_MS);
    window.addEventListener(NOTIFICATION_POLL_EVENT, refreshSilently);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener(NOTIFICATION_POLL_EVENT, refreshSilently);
    };
  }, [apiFilter, page, fetchNotifications]);

  const markAllRead = async () => {
    const previous = notifications;
    const prevCount = unreadCount;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    syncUnreadBadge(0);
    const { error } = await api.post('/api/notifications/read-all');
    if (error) {
      setNotifications(previous);
      setUnreadCount(prevCount);
      syncUnreadBadge(prevCount);
      setFetchError(error);
      return;
    }
    requestNotificationsRefresh();
    void fetchNotifications(apiFilter, page);
    setUndoToast({
      message: 'Marked all as read.',
      onUndo: () => {
        setNotifications(previous);
        setUnreadCount(prevCount);
        syncUnreadBadge(prevCount);
        setUndoToast(null);
      },
    });
    void queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
  };

  const list = displayList;

  const markRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await api.post(`/api/notifications/${id}/read`);
    requestNotificationsRefresh();
    void queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
  };

  const deleteNotification = async (id: string) => {
    const { error } = await api.delete(`/api/notifications/${id}`);
    if (error) throw new Error(error);
    const removed = notifications.find((item) => item.id === id);
    setNotifications((prev) => prev.filter((item) => item.id !== id));
    if (removed && !removed.is_read) setUnreadCount((count) => Math.max(0, count - 1));
    setTotalCount((count) => Math.max(0, count - 1));
    requestNotificationsRefresh();
    void queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
    const remaining = notifications.filter((item) => item.id !== id);
    if (remaining.length === 0 && page > 1) {
      const previous = page - 1;
      setPage(previous);
      void fetchNotifications(apiFilter, previous);
    }
  };

  const totalPages = Math.max(1, Math.ceil((totalCount || list.length) / PAGE_SIZE));

  const goToPage = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setPage(nextPage);
    void fetchNotifications(apiFilter, nextPage, { showLoader: true });
  };

  const emptySubtitle = isStaffRole(role)
    ? 'When a store needs attention or someone joins the team, it shows up here.'
    : 'When something happens in training, it shows up here.';

  return (
    <>
      <div
        className={cn(
          'mx-auto flex w-full flex-col gap-10 pb-12 pt-8',
          'pl-6 pr-10 sm:pl-8 sm:pr-16 lg:pl-10 lg:pr-20',
          WORKSPACE_CONTENT_MAX,
        )}
      >
        <header className="flex flex-col gap-6 border-b border-[color:color-mix(in_oklab,var(--line2)_70%,transparent)] pb-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sn-sm font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Notifications</p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-[clamp(1.85rem,3.4vw,2.15rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                Notifications
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            {unreadCount > 0 ? (
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3.5 text-sn-sm font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                onClick={markAllRead}
              >
                <CheckCheck className="size-4 text-[color:var(--t3)]" aria-hidden />
                Mark all read
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3.5 text-sn-sm font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              title="Notification settings"
              onClick={() => router.push('/notifications/preferences')}
            >
              <Settings className="size-4 text-[color:var(--t3)]" aria-hidden />
              Settings
            </button>
          </div>
        </header>

        <div className="flex flex-col gap-5 sm:gap-6">
          <section className="rounded-[12px] bg-[color:color-mix(in_oklab,var(--s2)_64%,var(--s3)_36%)] p-5 ring-1 ring-[color:color-mix(in_oklab,var(--line2)_70%,transparent)] sm:p-6">
            <div className="flex flex-col gap-2">
            <Tabs value={inboxTab} onValueChange={(v) => setInboxTab(v as InboxTab)} className="w-full min-w-0 sm:flex-1">
              <TabsList variant="line" className="h-auto w-full min-w-0 justify-start gap-2 bg-transparent p-0 sm:w-auto">
                {(
                  [
                    { id: 'all' as const, label: 'All' },
                    { id: 'unread' as const, label: 'Unread' },
                    { id: 'read' as const, label: 'Read' },
                  ] as const
                ).map((t) => (
                    <TabsTrigger
                      key={t.id}
                      value={t.id}
                      className="rounded-[10px] border-0 bg-transparent px-4 py-2.5 text-base font-normal text-[color:var(--t2)] shadow-none after:hidden data-[state=active]:bg-[color:var(--s3)] data-[state=active]:font-medium data-[state=active]:text-[color:var(--t1)] data-[state=active]:shadow-none sm:py-3"
                    >
                      {t.label}
                    </TabsTrigger>
                  ))}
              </TabsList>
            </Tabs>
            </div>
          </section>

          {fetchError && !loading ? (
            <div
              className={cn(
                'flex items-start gap-3 rounded-[12px] border border-[color:color-mix(in_oklab,var(--r)_35%,var(--line2))]',
                'bg-[color:var(--s1)] px-4 py-3 text-sn-sm leading-snug text-[color:var(--t2)]',
              )}
              role="alert"
            >
              <Info className="mt-0.5 size-4 shrink-0 text-[color:var(--r)]" aria-hidden />
              <span>{fetchError}</span>
            </div>
          ) : null}

          {loading ? (
            <NotificationsLoadingState />
          ) : (
            <ActivityNoticeCard
              hideHeader
              spacious
              className="min-h-[22rem]"
              pageSize={PAGE_SIZE}
              page={page}
              totalItems={totalCount}
              onPageChange={goToPage}
              serverPaged
              emptyTitle="All clear"
              emptySubtitle={emptySubtitle}
              onDelete={deleteNotification}
              items={list.map((item) => {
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
                    if (!item.is_read) void markRead(item.id);
                    const href = notificationHref(item);
                    if (href) router.push(href);
                  },
                };
              })}
            />
          )}
        </div>
      </div>

     

      {undoToast ? (
        <UndoToast message={undoToast.message} onUndo={undoToast.onUndo} onDismiss={() => setUndoToast(null)} />
      ) : null}
    </>
  );
}

export default function NotificationsPage() {
  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <NotificationsContent />
    </div>
  );
}
