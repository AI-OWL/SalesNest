'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useNotificationsUnreadCountQuery } from '@/hooks/useUnreadNotificationCount';

/** Matches Company DNA header: rounded control, subtle border, outline bell, iOS-style red count badge. */
export function GlobalNotificationButton({ className }: { className?: string }) {
  const user = useAuthStore((s) => s.user);
  const { data: unread = 0 } = useNotificationsUnreadCountQuery(Boolean(user));
  const showBadge = unread > 0;
  const label = unread > 99 ? '99+' : String(unread);

  return (
    <Link
      href="/notifications"
      prefetch
      aria-label={showBadge ? `Notifications, ${unread} unread` : 'Notifications'}
      className={cn(
        'relative flex size-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--t1)]',
        'transition-colors hover:bg-white/[0.06] active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        className,
      )}
    >
      <Bell className="size-[18px]" strokeWidth={1.75} aria-hidden />
      {showBadge ? (
        <span
          className="absolute -right-0.5 -top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-[4px] text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-[color:var(--s2)]"
          style={{ backgroundColor: 'var(--r)' }}
          aria-hidden
        >
          {label}
        </span>
      ) : null}
    </Link>
  );
}
