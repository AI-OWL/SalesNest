'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUnreadNotificationCount } from '@/hooks/useUnreadNotificationCount';

/** Matches Company Information header: rounded control, subtle border, outline bell. */
export function GlobalNotificationButton({ className }: { className?: string }) {
  const unread = useUnreadNotificationCount();
  const label =
    unread > 0
      ? `Notifications, ${unread > 99 ? '99+' : unread} unread`
      : 'Notifications';

  return (
    <Link
      href="/notifications"
      prefetch
      data-tour-id="nav-notifications"
      aria-label={label}
      className={cn(
        'relative flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)]',
        'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        className,
      )}
    >
      <Bell className="size-[17px]" strokeWidth={1.75} aria-hidden />
      {unread > 0 ? (
        <span
          className={cn(
            'absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full',
            'bg-[color:var(--blue)] px-1 text-sn-xs font-bold leading-none tabular-nums text-white',
            'ring-2 ring-[color:var(--s2)]',
          )}
          aria-hidden
        >
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}
