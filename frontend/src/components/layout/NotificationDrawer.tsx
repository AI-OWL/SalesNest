'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell, X, CheckCheck, Loader2, Trophy, Flame, AlertTriangle, Star, BarChart2,
  UserPlus, Search, Info, Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import { Button } from '@/components/ui/button';

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body?: string;
  action_url?: string;
  action_label?: string;
  is_read: boolean;
  created_at: string;
};

const TYPE_ICONS: Record<string, React.ElementType> = {
  achievement: Trophy,
  badge: Trophy,
  streak: Flame,
  streak_risk: AlertTriangle,
  points: Star,
  leaderboard: BarChart2,
  team: UserPlus,
  invite_accepted: UserPlus,
  research: Search,
  system: Info,
  update: Info,
  security: Shield,
};

function relTime(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

type Tab = 'all' | 'unread' | 'achievements';

export function NotificationDrawer({
  open,
  onClose,
  onCountChange,
}: {
  open: boolean;
  onClose: () => void;
  onCountChange?: (n: number) => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await api.get<{
      notifications: NotificationItem[];
      unread_count: number;
    }>(`/api/notifications?page=1&limit=50&filter=${tab}`);
    if (data?.notifications) setItems(data.notifications);
    if (typeof data?.unread_count === 'number') {
      setUnread(data.unread_count);
      onCountChange?.(data.unread_count);
    }
    setLoading(false);
  }, [tab, onCountChange]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const markAll = async () => {
    await api.post('/api/notifications/read-all');
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
    onCountChange?.(0);
  };

  const onItemClick = async (n: NotificationItem) => {
    if (!n.is_read) {
      await api.post(`/api/notifications/${n.id}/read`);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread((c) => Math.max(0, c - 1));
      onCountChange?.(Math.max(0, unread - 1));
    }
    if (n.action_url) {
      onClose();
      router.push(n.action_url);
    }
  };

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-[280] bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200"
        aria-label="Close notifications"
        onClick={onClose}
      />
      <aside
        className={cn(
          'fixed top-0 right-0 z-[290] h-full w-full max-w-[360px] flex flex-col',
          'bg-[#141624] border-l border-white/[0.08] shadow-2xl',
          'animate-in slide-in-from-right duration-300'
        )}
        role="dialog"
        aria-label="Notifications"
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-bold text-foreground">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            {unread > 0 && (
              <button
                type="button"
                onClick={markAll}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-muted text-muted-foreground"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex gap-1 px-3 py-2 border-b border-white/[0.06]">
          {(
            [
              { id: 'all' as const, label: 'All' },
              { id: 'unread' as const, label: 'Unread' },
              { id: 'achievements' as const, label: 'Mentions' },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'flex-1 py-2 rounded-lg text-xs font-semibold transition-colors',
                tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <CheckCheck className="w-12 h-12 text-muted-foreground/40 mb-3" />
              <p className="text-sm font-semibold text-foreground">You&apos;re all caught up!</p>
              <p className="text-xs text-muted-foreground mt-1">No notifications in this tab.</p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {items.map((n, i) => {
                const Icon = TYPE_ICONS[n.type] || Bell;
                return (
                  <li
                    key={n.id}
                    style={{ animationDelay: `${i * 40}ms` }}
                    className={cn(
                      'animate-in fade-in slide-in-from-right-2 duration-200',
                      !n.is_read && 'bg-primary/[0.06] border-l-2 border-l-primary'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onItemClick(n)}
                      className="w-full text-left px-4 py-3 hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="flex gap-3">
                        <div className="mt-0.5 text-primary">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-foreground leading-snug">{n.title}</p>
                          {n.body && (
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{n.body}</p>
                          )}
                          <p className="text-[10px] text-muted-foreground mt-2">{relTime(n.created_at)}</p>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="p-3 border-t border-white/[0.08]">
          <Button variant="outline" className="w-full" asChild>
            <Link href="/settings?tab=notifications" onClick={onClose}>
              Notification settings
            </Link>
          </Button>
        </div>
      </aside>
    </>
  );
}

export function NotificationBellButton({
  onOpen,
  count,
}: {
  onOpen: () => void;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative p-2.5 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      aria-label="Open notifications"
    >
      <Bell className="w-5 h-5" />
      {count > 0 && (
        <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground flex items-center justify-center tabular-nums">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </button>
  );
}
