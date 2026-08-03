'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUnreadNotificationCount } from '@/hooks/useUnreadNotificationCount';

/** Icon-button link to `/notifications` , pairs with `WorkspaceSettingsIconLink`. */
export function WorkspaceNotificationsIconLink({ className }: { className?: string }) {
  const unread = useUnreadNotificationCount();
  const label =
    unread > 0
      ? `Notifications, ${unread > 99 ? '99+' : unread} unread`
      : 'Notifications';

  return (
    <Link
      href="/notifications"
      className={cn(
        'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]',
        'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] shadow-sm',
        'transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
        className,
      )}
      aria-label={label}
      title={label}
      prefetch
    >
      <Bell className="h-4 w-4" aria-hidden />
      {unread > 0 ? (
        <span
          className={cn(
            'absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full',
            'bg-[color:var(--blue)] px-1 text-[10px] font-bold leading-none tabular-nums text-white',
            'ring-2 ring-[color:var(--bg)]',
          )}
          aria-hidden
        >
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}
