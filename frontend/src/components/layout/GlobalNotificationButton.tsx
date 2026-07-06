'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
/** Matches Company DNA header: rounded control, subtle border, outline bell. */
export function GlobalNotificationButton({ className }: { className?: string }) {
  return (
    <Link
      href="/notifications"
      prefetch
      data-tour-id="nav-notifications"
      aria-label="Notifications"
      className={cn(
        'relative flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)]',
        'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        className,
      )}
    >
      <Bell className="size-[17px]" strokeWidth={1.75} aria-hidden />
    </Link>
  );
}
