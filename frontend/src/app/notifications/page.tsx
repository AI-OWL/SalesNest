'use client';

/**
 * SalesNest Notifications Inbox
 *
 * Replaces the "Coming Soon" stub with a full notification inbox.
 * Uses existing: AppShell, ProtectedRoute, useAuthStore, api (authFetch)
 * Notification types: achievement, streak, streak_risk, points, leaderboard,
 *                     team, research, system, security
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Trophy, Flame, AlertTriangle, Star, BarChart2, UserPlus,
  Search, Info, Shield, Bell, Settings, CheckCheck, Trash2,
  ChevronRight, Loader2, Sparkles,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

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

type TabFilter = 'all' | 'unread' | 'achievements' | 'streak' | 'team' | 'system';

// ── Type config ───────────────────────────────────────────────────────────────

const TYPE_CONFIG: Record<string, {
  icon: React.ElementType;
  iconColor: string;
  borderColor: string;
  bgColor: string;
  urgent?: boolean;
}> = {
  achievement: {
    icon: Trophy,
    iconColor: 'text-level-gold',
    borderColor: 'border-l-level-gold',
    bgColor: 'bg-level-gold/5',
  },
  badge: {
    icon: Trophy,
    iconColor: 'text-level-gold',
    borderColor: 'border-l-level-gold',
    bgColor: 'bg-level-gold/5',
  },
  streak: {
    icon: Flame,
    iconColor: 'text-primary',
    borderColor: 'border-l-primary',
    bgColor: 'bg-primary/5',
  },
  streak_risk: {
    icon: AlertTriangle,
    iconColor: 'text-warning',
    borderColor: 'border-l-warning',
    bgColor: 'bg-warning/10',
    urgent: true,
  },
  streak_milestone: {
    icon: Flame,
    iconColor: 'text-primary',
    borderColor: 'border-l-primary',
    bgColor: 'bg-primary/5',
  },
  points: {
    icon: Star,
    iconColor: 'text-level-gold',
    borderColor: 'border-l-level-gold',
    bgColor: 'bg-level-gold/5',
  },
  call_completed: {
    icon: Bell,
    iconColor: 'text-primary',
    borderColor: 'border-l-primary',
    bgColor: 'bg-primary/5',
  },
  call_score_ready: {
    icon: BarChart2,
    iconColor: 'text-accent',
    borderColor: 'border-l-accent',
    bgColor: 'bg-accent/5',
  },
  perfect_call: {
    icon: Trophy,
    iconColor: 'text-level-gold',
    borderColor: 'border-l-level-gold',
    bgColor: 'bg-level-gold/5',
  },
  persona_ready: {
    icon: Sparkles,
    iconColor: 'text-[#8B5CF6]',
    borderColor: 'border-l-[#8B5CF6]',
    bgColor: 'bg-[#8B5CF6]/5',
  },
  leaderboard: {
    icon: BarChart2,
    iconColor: 'text-accent',
    borderColor: 'border-l-accent',
    bgColor: 'bg-accent/5',
  },
  team: {
    icon: UserPlus,
    iconColor: 'text-success',
    borderColor: 'border-l-success',
    bgColor: 'bg-success/5',
  },
  invite_accepted: {
    icon: UserPlus,
    iconColor: 'text-success',
    borderColor: 'border-l-success',
    bgColor: 'bg-success/5',
  },
  invite_received: {
    icon: UserPlus,
    iconColor: 'text-success',
    borderColor: 'border-l-success',
    bgColor: 'bg-success/5',
  },
  research: {
    icon: Search,
    iconColor: 'text-[#8B5CF6]',
    borderColor: 'border-l-[#8B5CF6]',
    bgColor: 'bg-[#8B5CF6]/5',
  },
  system: {
    icon: Info,
    iconColor: 'text-muted-foreground',
    borderColor: 'border-l-muted-foreground',
    bgColor: 'bg-muted',
  },
  update: {
    icon: Info,
    iconColor: 'text-muted-foreground',
    borderColor: 'border-l-muted-foreground',
    bgColor: 'bg-muted',
  },
  security: {
    icon: Shield,
    iconColor: 'text-destructive',
    borderColor: 'border-l-destructive',
    bgColor: 'bg-destructive/5',
    urgent: true,
  },
};

const DEFAULT_TYPE_CONFIG = {
  icon: Bell,
  iconColor: 'text-muted-foreground',
  borderColor: 'border-l-border',
  bgColor: '',
};

function getTypeConfig(type: string) {
  return TYPE_CONFIG[type] || DEFAULT_TYPE_CONFIG;
}

// ── Relative time ─────────────────────────────────────────────────────────────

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

// ── Mock data (shown when backend table doesn't exist yet) ────────────────────

const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: 'm1',
    type: 'streak',
    title: '🔥 Day 7 Streak — Keep it going!',
    body: 'You\'ve practiced for 7 days in a row. Your 2x streak multiplier is active.',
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
    action_label: 'See What\'s New',
    is_read: true,
    created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'm9',
    type: 'security',
    title: 'New sign-in from Austin, TX',
    body: 'A new device signed into your account. If this wasn\'t you, secure your account.',
    action_url: '/settings?tab=security',
    action_label: 'Review Sessions',
    is_read: true,
    created_at: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(),
  },
];

// ── Notification Item ─────────────────────────────────────────────────────────

function NotificationItem({
  notification,
  onRead,
  onDelete,
}: {
  notification: Notification;
  onRead: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const router = useRouter();
  const cfg = getTypeConfig(notification.type);
  const Icon = cfg.icon;

  const handleClick = () => {
    if (!notification.is_read) onRead(notification.id);
    if (notification.action_url) router.push(notification.action_url);
  };

  return (
    <div
      className={cn(
        'group relative flex gap-4 p-4 rounded-xl border-l-4 transition-all duration-200',
        cfg.borderColor,
        !notification.is_read ? 'bg-card/80 shadow-sm' : 'bg-background hover:bg-card/50',
        cfg.urgent && !notification.is_read && cn(cfg.bgColor),
        'cursor-pointer hover:shadow-md'
      )}
      onClick={handleClick}
    >
      {/* Icon */}
      <div className={cn(
        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5',
        !notification.is_read ? cfg.bgColor || 'bg-muted' : 'bg-muted'
      )}>
        <Icon className={cn('w-5 h-5', cfg.iconColor)} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2">
          <p className={cn(
            'text-sm leading-snug flex-1',
            !notification.is_read ? 'font-semibold text-foreground' : 'font-medium text-foreground/80'
          )}>
            {notification.title}
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
              {relativeTime(notification.created_at)}
            </span>
            {!notification.is_read && (
              <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
            )}
          </div>
        </div>

        {notification.body && (
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed line-clamp-2">
            {notification.body}
          </p>
        )}

        {notification.action_label && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary mt-2 hover:underline">
            {notification.action_label}
            <ChevronRight className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Delete button (visible on hover) */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete(notification.id);
        }}
        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
        title="Delete notification"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ── Skeleton item ─────────────────────────────────────────────────────────────

function SkeletonItem() {
  return (
    <div className="flex gap-4 p-4 rounded-xl border border-border">
      <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-3/4 rounded" />
        <Skeleton className="h-3 w-full rounded" />
        <Skeleton className="h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

// ── Tab pills ─────────────────────────────────────────────────────────────────

const TABS: { id: TabFilter; label: string }[] = [
  { id: 'all',          label: 'All' },
  { id: 'unread',       label: 'Unread' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'streak',       label: 'Streak' },
  { id: 'team',         label: 'Team' },
  { id: 'system',       label: 'System' },
];

// ── Undo toast ────────────────────────────────────────────────────────────────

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
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-xl bg-card border border-border shadow-xl text-sm font-semibold text-foreground">
      {message}
      {onUndo && (
        <button
          onClick={onUndo}
          className="text-primary hover:underline text-sm font-bold"
        >
          Undo
        </button>
      )}
      <button onClick={onDismiss} className="text-muted-foreground hover:text-foreground ml-1">✕</button>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

function NotificationsContent() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  const [summary, setSummary] = useState<{
    streak_current: number;
    streak_longest: number;
    xp_total: number;
    pending_team_invites_sent: number;
    pending_team_invites_received: number;
  } | null>(null);
  const [undoToast, setUndoToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const [useMock, setUseMock] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async (tab: TabFilter, pg: number, append = false) => {
    if (pg === 1) setLoading(true);
    else setLoadingMore(true);

    const { data, error } = await api.get<{
      notifications: Notification[];
      total: number;
      unread_count: number;
      has_more: boolean;
      counts?: Record<string, number>;
      summary?: {
        streak_current: number;
        streak_longest: number;
        xp_total: number;
        pending_team_invites_sent: number;
        pending_team_invites_received: number;
      };
    }>(`/api/notifications?page=${pg}&limit=20&filter=${tab}`);

    if (error || !data) {
      // Backend unavailable — use mock data for demo
      setUseMock(true);
      setNotifications(MOCK_NOTIFICATIONS);
      const unreadList = MOCK_NOTIFICATIONS.filter((n) => !n.is_read);
      setUnreadCount(unreadList.length);
      setTabCounts({
        all: unreadList.length,
        unread: unreadList.length,
        achievements: unreadList.filter((n) =>
          [
            'achievement',
            'badge',
            'points',
            'call_completed',
            'call_score_ready',
            'perfect_call',
            'persona_ready',
          ].includes(n.type),
        ).length,
        streak: unreadList.filter((n) => ['streak', 'streak_risk', 'streak_milestone'].includes(n.type)).length,
        team: unreadList.filter((n) => ['team', 'invite_accepted', 'invite_received'].includes(n.type)).length,
        system: unreadList.filter((n) => ['system', 'security', 'update', 'research'].includes(n.type)).length,
      });
      setSummary(null);
      setHasMore(false);
    } else {
      setUseMock(false);
      if (append) {
        setNotifications((prev) => [...prev, ...data.notifications]);
      } else {
        setNotifications(data.notifications);
        setUnreadCount(data.unread_count);
        if (data.counts) setTabCounts(data.counts);
        setSummary(data.summary ?? null);
      }
      setHasMore(data.has_more);
    }

    setLoading(false);
    setLoadingMore(false);
  }, []);

  useEffect(() => {
    setPage(1);
    fetchNotifications(activeTab, 1);
  }, [activeTab, fetchNotifications]);

  // Infinite scroll
  useEffect(() => {
    if (!hasMore || loadingMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPage((p) => {
            const next = p + 1;
            fetchNotifications(activeTab, next, true);
            return next;
          });
        }
      },
      { threshold: 0.1 }
    );
    const el = bottomRef.current;
    if (el) observer.observe(el);
    return () => { if (el) observer.unobserve(el); };
  }, [hasMore, loadingMore, activeTab, fetchNotifications]);

  const markRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => n.id === id ? { ...n, is_read: true } : n)
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    if (!useMock) {
      await api.post(`/api/notifications/${id}/read`);
    }
  };

  const deleteNotification = async (id: string) => {
    const n = notifications.find((x) => x.id === id);
    setNotifications((prev) => prev.filter((x) => x.id !== id));
    if (n && !n.is_read) setUnreadCount((c) => Math.max(0, c - 1));
    if (!useMock) {
      await api.delete(`/api/notifications/${id}`);
    }
  };

  const markAllRead = async () => {
    const previous = notifications;
    const prevCount = unreadCount;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    if (!useMock) {
      await api.post('/api/notifications/read-all');
    }
    setUndoToast({
      message: 'Marked all as read.',
      onUndo: () => {
        setNotifications(previous);
        setUnreadCount(prevCount);
        setUndoToast(null);
      },
    });
  };

  // Filter displayed notifications by tab (for mock mode)
  const filteredNotifications = useMock
    ? notifications.filter((n) => {
        if (activeTab === 'all') return true;
        if (activeTab === 'unread') return !n.is_read;
        if (activeTab === 'achievements') {
          return [
            'achievement',
            'badge',
            'points',
            'call_completed',
            'call_score_ready',
            'perfect_call',
            'persona_ready',
          ].includes(n.type);
        }
        if (activeTab === 'streak') return ['streak', 'streak_risk', 'streak_milestone'].includes(n.type);
        if (activeTab === 'team') return ['team', 'invite_accepted', 'invite_received'].includes(n.type);
        if (activeTab === 'system') {
          return ['system', 'security', 'update', 'research'].includes(n.type);
        }
        return true;
      })
    : notifications;

  const activeUnread = filteredNotifications.filter((n) => !n.is_read).length;

  // Empty state messages
  const emptyMessages: Record<TabFilter, string> = {
    all: 'You\'re all caught up! 🎉',
    unread: 'No unread notifications',
    achievements: 'Complete calls to earn your first achievement',
    streak: 'Start practicing daily to build a streak',
    team: 'Invite teammates to see team updates here',
    system: 'No system notifications',
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-8 py-8">
      {/* Header — matches leads/pricing title + muted subtitle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Notifications</h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-primary text-primary-foreground text-xs font-bold">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-1">
            Training results, streaks, team invites, and product updates.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeUnread > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllRead} className="text-sm">
              <CheckCheck className="w-4 h-4 mr-1.5" />
              Mark all read
            </Button>
          )}
          <button
            onClick={() => router.push('/settings?tab=notifications')}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Notification settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="h-px bg-border" />

      {/* Tab filter */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {TABS.map((tab) => {
          const c = tabCounts[tab.id] ?? (tab.id === 'all' || tab.id === 'unread' ? unreadCount : 0);
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all duration-150 flex items-center gap-1.5 shrink-0',
                activeTab === tab.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted text-muted-foreground hover:bg-card hover:text-foreground'
              )}
            >
              {tab.label}
              {c > 0 && activeTab !== tab.id && (
                <span className="min-w-[1rem] h-4 px-1 rounded-full bg-primary/20 text-primary text-[9px] font-bold flex items-center justify-center">
                  {c > 99 ? '99+' : c}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!useMock && summary && (
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground border border-border rounded-xl px-4 py-3 bg-muted/30">
          <span>
            <span className="font-semibold text-foreground">{summary.streak_current}</span> day streak
            {summary.streak_longest > 0 ? (
              <span className="ml-1">(best {summary.streak_longest}d)</span>
            ) : null}
          </span>
          <span className="text-border">·</span>
          <span>
            <span className="font-semibold text-foreground">{summary.xp_total.toLocaleString()}</span> XP
          </span>
          <span className="text-border">·</span>
          <span>
            Team invites:{' '}
            <span className="font-semibold text-foreground">{summary.pending_team_invites_sent}</span> pending
            (sent)
            {summary.pending_team_invites_received > 0 ? (
              <span className="ml-1">
                · <span className="font-semibold text-foreground">{summary.pending_team_invites_received}</span>{' '}
                for you
              </span>
            ) : null}
          </span>
        </div>
      )}

      {/* Mock mode banner */}
      {useMock && (
        <div className="flex items-center gap-3 p-3 rounded-xl border border-border bg-muted/50 text-sm text-muted-foreground">
          <Info className="w-4 h-4 shrink-0 text-accent" />
          <span>Showing example notifications — real-time notifications will appear here once you start practicing.</span>
        </div>
      )}

      {/* Notification list */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => <SkeletonItem key={i} />)}
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center">
            <Bell className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="text-base font-semibold text-foreground">{emptyMessages[activeTab]}</p>
          {activeTab === 'all' && (
            <p className="text-sm text-muted-foreground">Keep practicing to unlock achievements and streaks!</p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredNotifications.map((n) => (
            <NotificationItem
              key={n.id}
              notification={n}
              onRead={markRead}
              onDelete={deleteNotification}
            />
          ))}

          {/* Load more sentinel */}
          {!useMock && (
            <div ref={bottomRef}>
              {loadingMore && (
                <div className="space-y-3 pt-2">
                  {[...Array(3)].map((_, i) => <SkeletonItem key={i} />)}
                </div>
              )}
              {!hasMore && !loading && filteredNotifications.length > 0 && (
                <p className="text-center text-xs text-muted-foreground py-6">
                  You've seen all notifications
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Undo toast */}
      {undoToast && (
        <UndoToast
          message={undoToast.message}
          onUndo={undoToast.onUndo}
          onDismiss={() => setUndoToast(null)}
        />
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <NotificationsContent />
      </AppShell>
    </ProtectedRoute>
  );
}
