'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import {
  notificationsUnreadCountQueryKey,
  useUnreadNotificationCount,
} from '@/hooks/useUnreadNotificationCount';
import { teamsMotion } from '@/features/teams/motion';

type InboxItem = {
  id: string;
  title?: string;
  body?: string | null;
  action_url?: string | null;
  is_read?: boolean;
  created_at?: string;
  type?: string;
};

const BELL_BTN_CLASS = cn(
  'relative flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)]',
  'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
);

/** Bell with unread badge + dropdown (latest 20). Reps can use `linkToInbox` → `/notifications`. */
export function GlobalNotificationButton({
  className,
  linkToInbox = false,
}: {
  className?: string;
  linkToInbox?: boolean;
}) {
  const unread = useUnreadNotificationCount();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const prevUnread = useRef(unread);

  const listQuery = useQuery({
    queryKey: ['notifications', 'dropdown'],
    queryFn: async () => {
      const { data, error } = await api.get<{ notifications: InboxItem[] }>(
        '/api/notifications?page=1&limit=20&filter=all',
      );
      if (error) return [] as InboxItem[];
      return data?.notifications || [];
    },
    enabled: open,
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const badgePop = unread > prevUnread.current;
  useEffect(() => {
    prevUnread.current = unread;
  }, [unread]);

  async function markRead(id: string, href?: string | null) {
    await api.post(`/api/notifications/${id}/read`, {});
    void qc.invalidateQueries({ queryKey: notificationsUnreadCountQueryKey });
    void qc.invalidateQueries({ queryKey: ['notifications'] });
    if (href) {
      window.location.href = href;
    }
  }

  const label =
    unread > 0
      ? `Notifications, ${unread > 99 ? '99+' : unread} unread`
      : 'Notifications';

  const badge =
    unread > 0 ? (
      <motion.span
        key={unread}
        initial={reduce || !badgePop ? false : { scale: 0.6 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 500, damping: 22 }}
        className={cn(
          'absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full',
          'bg-[color:var(--blue)] px-1 text-sn-xs font-bold leading-none tabular-nums text-white',
          'ring-2 ring-[color:var(--s2)]',
        )}
        aria-hidden
      >
        {unread > 99 ? '99+' : unread}
      </motion.span>
    ) : null;

  if (linkToInbox) {
    return (
      <Link
        href="/notifications"
        prefetch
        data-tour-id="nav-notifications"
        aria-label={label}
        className={cn(BELL_BTN_CLASS, className)}
      >
        <Bell className="size-[17px]" strokeWidth={1.75} aria-hidden />
        {badge}
      </Link>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-tour-id="nav-notifications"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={cn(BELL_BTN_CLASS, className)}
      >
        <Bell className="size-[17px]" strokeWidth={1.75} aria-hidden />
        {badge}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label="Notifications"
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
            transition={{ duration: teamsMotion.duration.fade, ease: teamsMotion.ease }}
            className="absolute right-0 z-50 mt-2 w-[min(92vw,22rem)] overflow-hidden rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-[color:var(--line)] px-3 py-2">
              <span className="text-sm font-medium text-[color:var(--t1)]">Notifications</span>
              <Link
                href="/notifications"
                className="text-xs text-[color:var(--blue)]"
                onClick={() => setOpen(false)}
              >
                View all
              </Link>
            </div>
            <ul className="max-h-80 overflow-y-auto" aria-live="polite">
              {(listQuery.data || []).length === 0 && !listQuery.isLoading ? (
                <li className="px-3 py-6 text-center text-sm text-[color:var(--t3)]">
                  You’re all caught up
                </li>
              ) : null}
              {(listQuery.data || []).map((n, i) => (
                <motion.li
                  key={n.id}
                  initial={reduce ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: reduce ? 0 : Math.min(i, 8) * 0.03,
                    duration: 0.2,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void markRead(n.id, n.action_url)}
                    className={cn(
                      'block w-full border-b border-[color:var(--line)] px-3 py-2.5 text-left hover:bg-[color:var(--s3)]',
                      !n.is_read && 'bg-[color:var(--s2)]',
                    )}
                  >
                    <div className="text-sm font-medium text-[color:var(--t1)]">{n.title}</div>
                    {n.body ? (
                      <div className="mt-0.5 line-clamp-2 text-xs text-[color:var(--t2)]">{n.body}</div>
                    ) : null}
                  </button>
                </motion.li>
              ))}
              {listQuery.isLoading ? (
                <li className="space-y-2 p-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-10 animate-pulse rounded bg-[color:var(--s3)]" />
                  ))}
                </li>
              ) : null}
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
