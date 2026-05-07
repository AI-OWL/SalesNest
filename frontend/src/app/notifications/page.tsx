'use client';

/**
 * SalesNest Notifications Inbox — Apple-like density, shadcn tabs, starred (local), sidebar unread sync.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SalesNestInboxNotificationRow } from '@/components/ui/notifications-menu';
import {
  Trophy,
  Flame,
  AlertTriangle,
  Star,
  BarChart2,
  UserPlus,
  Search,
  ChevronLeft,
  ChevronRight,
  Info,
  Shield,
  Bell,
  CheckCheck,
  Sparkles,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { loadStarredNotificationIds, toggleStarredNotificationId } from '@/lib/notifications/starredStorage';
import {
  setNotificationsUnreadCountCache,
  notificationsUnreadCountQueryKey,
} from '@/hooks/useUnreadNotificationCount';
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

type InboxTab = 'all' | 'unread' | 'read' | 'starred';

const TYPE_CONFIG: Record<string, { icon: LucideIcon; iconColor: string }> = {
  achievement: { icon: Trophy, iconColor: 'text-level-gold' },
  badge: { icon: Trophy, iconColor: 'text-level-gold' },
  streak: { icon: Flame, iconColor: 'text-primary' },
  streak_risk: { icon: AlertTriangle, iconColor: 'text-warning' },
  streak_milestone: { icon: Flame, iconColor: 'text-primary' },
  points: { icon: Star, iconColor: 'text-level-gold' },
  call_completed: { icon: Bell, iconColor: 'text-primary' },
  call_score_ready: { icon: BarChart2, iconColor: 'text-accent' },
  perfect_call: { icon: Trophy, iconColor: 'text-level-gold' },
  persona_ready: { icon: Sparkles, iconColor: 'text-primary' },
  leaderboard: { icon: BarChart2, iconColor: 'text-accent' },
  team: { icon: UserPlus, iconColor: 'text-success' },
  invite_accepted: { icon: UserPlus, iconColor: 'text-success' },
  invite_received: { icon: UserPlus, iconColor: 'text-success' },
  research: { icon: Search, iconColor: 'text-primary' },
  system: { icon: Info, iconColor: 'text-muted-foreground' },
  update: { icon: Info, iconColor: 'text-muted-foreground' },
  security: { icon: Shield, iconColor: 'text-destructive' },
};

const DEFAULT_TYPE_CONFIG = { icon: Bell, iconColor: 'text-muted-foreground' };

function getTypeConfig(type: string) {
  return TYPE_CONFIG[type] || DEFAULT_TYPE_CONFIG;
}

function relativeTime(isoString: string): string {
  const now = Date.now();
  const then = new Date(isoString).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(isoString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function absoluteTime(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: 'm1',
    type: 'streak',
    title: '🔥 Day 7 Streak — Keep it going!',
    body: "You've practiced for 7 days in a row. Your 2x streak multiplier is active.",
    action_url: '/training',
    action_label: 'Make a Call',
    is_read: false,
    created_at: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
  },
  {
    id: 'm2',
    type: 'achievement',
    title: 'Badge Unlocked: Week Warrior 🏅',
    body: 'You maintained a 7-day practice streak. Incredible consistency!',
    action_url: '/achievements',
    action_label: 'View Badges',
    is_read: false,
    created_at: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
  },
  {
    id: 'm3',
    type: 'points',
    title: '+150 points — Perfect Communication',
    body: 'You scored 97% on your last call. Outstanding performance!',
    is_read: false,
    created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm4',
    type: 'leaderboard',
    title: 'You moved up to #12 on the leaderboard ▲5',
    body: 'Keep making calls to climb higher this week.',
    action_url: '/leaderboard',
    action_label: 'View Leaderboard',
    is_read: true,
    created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm5',
    type: 'team',
    title: 'Jane Smith accepted your invitation',
    body: 'Your team now has 4 members.',
    action_url: '/settings?tab=team',
    action_label: 'View Team',
    is_read: true,
    created_at: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm6',
    type: 'research',
    title: 'Persona research complete: Elon Musk',
    body: 'OCEAN profile and voice parameters are ready for practice.',
    action_url: '/training',
    action_label: 'View Persona',
    is_read: true,
    created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm7',
    type: 'streak_risk',
    title: '⚠️ Your streak ends in 2 hours',
    body: 'Complete any action before midnight to keep your 23-day streak.',
    action_url: '/training',
    action_label: 'Make a Call',
    is_read: true,
    created_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm8',
    type: 'system',
    title: 'SalesNest AI v2.0 is here',
    body: 'New voice modulation, OCEAN-based personas, and real-time sentiment tracking are live.',
    action_url: '/home',
    action_label: "See What's New",
    is_read: true,
    created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm9',
    type: 'security',
    title: 'New sign-in from Austin, TX',
    body: "A new device signed into your account. If this wasn't you, secure your account.",
    action_url: '/settings?tab=security',
    action_label: 'Review Sessions',
    is_read: true,
    created_at: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(),
  },
];

const SALES_REP_ALLOWED_TYPES = new Set([
  'achievement',
  'badge',
  'streak',
  'streak_risk',
  'streak_milestone',
  'points',
  'call_completed',
  'call_score_ready',
  'perfect_call',
  'persona_ready',
  'leaderboard',
  'research',
]);

function filterNotificationsForRole(list: Notification[], role?: string | null) {
  if (role === 'salesrep') {
    return list.filter((n) => SALES_REP_ALLOWED_TYPES.has(String(n.type || '').toLowerCase()));
  }
  return list;
}

function SkeletonItem() {
  return (
    <div className="flex gap-3 px-3 py-3.5 sm:px-4 sm:py-4">
      <Skeleton className="size-10 shrink-0 rounded-[10px] bg-white/[0.08] sm:size-11" />
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
        <Skeleton className="h-3 w-24 rounded-md bg-white/[0.08]" />
        <Skeleton className="h-4 w-[78%] rounded-md bg-white/[0.08]" />
        <Skeleton className="h-3 w-full max-w-md rounded-md bg-white/[0.08]" />
      </div>
    </div>
  );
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
          className="shrink-0 rounded-[10px] px-2 py-1 text-sm font-semibold text-[color:var(--blue)] transition-colors duration-200 hover:bg-white/[0.06]"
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
  if (inboxTab === 'starred') return 'all';
  return 'all';
}

function NotificationsContent() {
  const PAGE_SIZE = 20;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [inboxTab, setInboxTab] = useState<InboxTab>('all');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false); // kept for backend compatibility
  const [totalCount, setTotalCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  const [undoToast, setUndoToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const [useMock, setUseMock] = useState(false);
  const [starredIds, setStarredIds] = useState<Set<string>>(() => loadStarredNotificationIds());
  const bottomRef = useRef<HTMLDivElement>(null);
  const role = useAuthStore((s) => s.role);

  const apiFilter = useMemo(() => computeApiFilter(inboxTab), [inboxTab]);

  const displayList = useMemo(() => {
    let list = notifications;
    if (useMock) {
      if (inboxTab === 'unread') list = list.filter((n) => !n.is_read);
      if (inboxTab === 'read') list = list.filter((n) => n.is_read);
    }
    if (inboxTab === 'starred') list = list.filter((n) => starredIds.has(n.id));
    return list;
  }, [notifications, inboxTab, starredIds, useMock]);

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
    async (filter: string, pg: number) => {
      setLoading(true);

      const { data, error } = await api.get<{
        notifications: Notification[];
        total: number;
        unread_count: number;
        has_more: boolean;
        counts?: Record<string, number>;
      }>(`/api/notifications?page=${pg}&limit=20&filter=${filter}`);

      if (error || !data) {
        setUseMock(true);
        const filteredMock = filterNotificationsForRole(MOCK_NOTIFICATIONS, role);
        setNotifications(filteredMock);
        setTotalCount(filteredMock.length);
        const unreadList = filteredMock.filter((n) => !n.is_read);
        setUnreadCount(unreadList.length);
        setTabCounts({
          all: filteredMock.length,
          unread: unreadList.length,
        });
        setHasMore(false);
      } else {
        setUseMock(false);
        const filteredLive = filterNotificationsForRole(data.notifications, role);
        setNotifications(filteredLive);
        setTotalCount(filteredLive.length);
        setUnreadCount(filteredLive.filter((n) => !n.is_read).length);
        if (data.counts) setTabCounts(data.counts);
        setHasMore(data.has_more);
      }

      setLoading(false);
    },
    [role],
  );

  useEffect(() => {
    setPage(1);
    fetchNotifications(apiFilter, 1);
  }, [apiFilter, fetchNotifications]);

  const markAllRead = async () => {
    const previous = notifications;
    const prevCount = unreadCount;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    syncUnreadBadge(0);
    if (!useMock) {
      await api.post('/api/notifications/read-all');
    }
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
    if (!useMock) await api.post(`/api/notifications/${id}/read`);
    void queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
  };

  const deleteNotification = async (id: string) => {
    const n = notifications.find((x) => x.id === id);
    setNotifications((prev) => prev.filter((x) => x.id !== id));
    if (n && !n.is_read) setUnreadCount((c) => Math.max(0, c - 1));
    if (!useMock) await api.delete(`/api/notifications/${id}`);
    void queryClient.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
  };

  const toggleReadState = (id: string, markAsRead: boolean) => {
    const target = notifications.find((n) => n.id === id);
    if (!target) return;
    if (target.is_read === markAsRead) return;

    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: markAsRead } : n)));
    setUnreadCount((count) => {
      const next = markAsRead ? Math.max(0, count - 1) : count + 1;
      return next;
    });
  };

  const toggleStar = (id: string) => {
    const next = toggleStarredNotificationId(id);
    setStarredIds(new Set(next));
  };

  const inboxBadge = (tab: InboxTab) => {
    if (useMock) {
      const base = filterNotificationsForRole(MOCK_NOTIFICATIONS, role);
      if (tab === 'all') return base.length;
      if (tab === 'unread') return base.filter((n) => !n.is_read).length;
      if (tab === 'read') return base.filter((n) => n.is_read).length;
      return base.filter((n) => starredIds.has(n.id)).length;
    }
    if (tab === 'unread') return tabCounts.unread ?? unreadCount;
    if (tab === 'all') return tabCounts.all ?? unreadCount;
    if (tab === 'read') return notifications.filter((n) => n.is_read).length;
    return notifications.filter((n) => starredIds.has(n.id)).length;
  };

  const activeUnreadInView = list.filter((n) => !n.is_read).length;
  const totalPages = useMemo(() => {
    if (useMock) return 1;
    return Math.max(1, Math.ceil((totalCount || list.length) / PAGE_SIZE));
  }, [PAGE_SIZE, list.length, totalCount, useMock, role, starredIds, notifications, tabCounts, unreadCount]);

  const visiblePages = useMemo(() => {
    const windowSize = 5;
    const start = Math.max(1, page - Math.floor(windowSize / 2));
    const end = Math.min(totalPages, start + windowSize - 1);
    const adjustedStart = Math.max(1, end - windowSize + 1);
    return Array.from({ length: end - adjustedStart + 1 }, (_, i) => adjustedStart + i);
  }, [page, totalPages]);

  const goToPage = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setPage(nextPage);
    void fetchNotifications(apiFilter, nextPage);
  };

  return (
    <>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-6 border-b border-[color:color-mix(in_oklab,var(--line2)_70%,transparent)] pb-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">Inbox</p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                Notifications
              </h1>
              {unreadCount > 0 ? (
                <span className="rounded-[8px] bg-[color:color-mix(in_oklab,var(--s2)_82%,var(--s3)_18%)] px-2.5 py-1 text-xs font-medium tabular-nums text-[color:var(--t2)] ring-1 ring-[color:color-mix(in_oklab,var(--line2)_75%,transparent)]">
                  {unreadCount > 99 ? '99+' : unreadCount} new
                </span>
              ) : null}
            </div>
            <p className="max-w-xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
              Track rep progress, streak momentum, invite activity, and critical system alerts in one clean inbox.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            {activeUnreadInView > 0 ? (
              <button
                type="button"
                className="inline-flex h-9 items-center gap-2 rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] hover:text-[color:var(--t1)]"
                onClick={markAllRead}
              >
                <CheckCheck className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                Mark all read
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] hover:text-[color:var(--t1)]"
              title="Notification settings"
              onClick={() => router.push('/notifications/preferences')}
            >
              <Settings className="size-3.5 text-[color:var(--t3)]" aria-hidden />
              Settings
            </button>
          </div>
        </header>

        <div className="flex flex-col gap-4 sm:gap-5">
          <section className="rounded-[12px] bg-[color:color-mix(in_oklab,var(--s2)_64%,var(--s3)_36%)] p-4 ring-1 ring-[color:color-mix(in_oklab,var(--line2)_70%,transparent)] sm:p-5">
            <div className="flex flex-col gap-2">
            <Tabs value={inboxTab} onValueChange={(v) => setInboxTab(v as InboxTab)} className="w-full min-w-0 sm:flex-1">
              <TabsList variant="line" className="h-auto w-full min-w-0 justify-start gap-2 bg-transparent p-0 sm:w-auto">
                {(
                  [
                    { id: 'all' as const, label: 'All' },
                    { id: 'unread' as const, label: 'Unread' },
                    { id: 'read' as const, label: 'Read' },
                    { id: 'starred' as const, label: 'Starred' },
                  ] as const
                ).map((t) => {
                  const c = inboxBadge(t.id);
                  return (
                    <TabsTrigger
                      key={t.id}
                      value={t.id}
                      className="group rounded-[10px] border-0 bg-transparent px-3 py-2 text-[15px] font-normal text-[color:var(--t2)] shadow-none after:hidden data-[state=active]:bg-[color:color-mix(in_oklab,var(--blue)_13%,transparent)] data-[state=active]:font-medium data-[state=active]:text-[color:var(--t1)] data-[state=active]:shadow-none sm:py-2.5"
                    >
                      <span>{t.label}</span>
                      {c > 0 ? (
                        <span className="ml-1.5 min-w-[1.25rem] tabular-nums text-[13px] font-medium text-[color:var(--t3)] group-data-[state=active]:text-[color:var(--t2)]">
                          {c > 99 ? '99+' : c}
                        </span>
                      ) : null}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
            </div>
          </section>

          {useMock ? (
            <div
              className={cn(
                'flex items-start gap-3 rounded-[12px] border border-dashed border-[color:color-mix(in_oklab,white_14%,var(--line2))]',
                'bg-[color:var(--s1)] px-4 py-3 text-[13px] leading-snug text-[color:var(--t2)]',
              )}
            >
              <Info className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
              <span>Sample notifications — connect backend notifications to load your team’s real inbox. Stars are saved in this browser.</span>
            </div>
          ) : null}

          {loading ? (
            <div className={cn(ENTERPRISE_SURFACE_STATIC, 'divide-y divide-[color:var(--line2)] overflow-hidden border-0 ring-0')}>
              {[...Array(5)].map((_, i) => (
                <SkeletonItem key={i} />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col items-center justify-center gap-3 py-20 text-center border-0 ring-0')}>
              <div className="flex size-12 items-center justify-center rounded-full bg-[color:var(--s2)]">
                <Bell className="size-5 text-[color:var(--t3)]" aria-hidden />
              </div>
              <p className="text-[15px] font-medium text-[color:var(--t1)]">
                {inboxTab === 'starred' ? 'No starred notifications yet' : "You're all caught up"}
              </p>
              <p className="max-w-sm text-[13px] text-[color:var(--t2)]">
                New coaching outcomes, milestones, and updates will appear here.
              </p>
            </div>
          ) : (
            <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden border-0 ring-0')}>
              <ul className="m-0 list-none divide-y divide-[color:var(--line2)] p-0" role="list">
                {list.map((n) => {
                  const cfg = getTypeConfig(n.type);
                  return (
                    <li key={n.id} className="list-none">
                      <SalesNestInboxNotificationRow
                        notification={n}
                        typeIcon={cfg.icon}
                        typeIconClassName={cfg.iconColor}
                        relativeTimeLabel={relativeTime(n.created_at)}
                        absoluteTimeLabel={absoluteTime(n.created_at)}
                        isStarred={starredIds.has(n.id)}
                        onRead={markRead}
                        onToggleReadState={toggleReadState}
                        onDelete={deleteNotification}
                        onToggleStar={toggleStar}
                      />
                    </li>
                  );
                })}
              </ul>

              {!useMock ? (
                <div ref={bottomRef} className="border-t border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-3 py-3 sm:px-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[12px] text-[color:var(--t3)]">
                      Page {page} of {totalPages}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => goToPage(page - 1)}
                        disabled={page <= 1}
                        className="inline-flex h-8 items-center gap-1 rounded-[8px] px-2.5 text-[12px] font-medium text-[color:var(--t2)] ring-1 ring-[color:var(--line2)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <ChevronLeft className="size-3.5" />
                        Prev
                      </button>
                      {visiblePages.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => goToPage(p)}
                          className={cn(
                            'inline-flex h-8 min-w-8 items-center justify-center rounded-[8px] px-2 text-[12px] font-medium ring-1 transition-colors',
                            p === page
                              ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] text-[color:var(--t1)] ring-[color:color-mix(in_oklab,var(--blue)_45%,transparent)]'
                              : 'text-[color:var(--t2)] ring-[color:var(--line2)] hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] hover:text-[color:var(--t1)]',
                          )}
                        >
                          {p}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => goToPage(page + 1)}
                        disabled={page >= totalPages || !hasMore}
                        className="inline-flex h-8 items-center gap-1 rounded-[8px] px-2.5 text-[12px] font-medium text-[color:var(--t2)] ring-1 ring-[color:var(--line2)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Next
                        <ChevronRight className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  {totalPages === 1 ? (
                    <p className="pt-2 text-center text-[11px] text-[color:var(--t3)]">All notifications fit on one page</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <DashboardAppFooter />

      {undoToast ? (
        <UndoToast message={undoToast.message} onUndo={undoToast.onUndo} onDismiss={() => setUndoToast(null)} />
      ) : null}
    </>
  );
}

export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
          <NotificationsContent />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
