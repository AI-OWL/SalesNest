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
        'relative flex size-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40',
        className,
      )}
    >
      <Bell className="size-5" strokeWidth={1.5} aria-hidden />
      {showBadge ? (
        <span
          className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[10px] font-semibold leading-none tabular-nums text-white"
          style={{ backgroundColor: 'var(--r)' }}
          aria-hidden
        >
          {label}
        </span>
      ) : null}
    </Link>
  );
}
