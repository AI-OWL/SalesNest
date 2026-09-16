'use client';

import Link from 'next/link';
import { Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';

/** Same chrome as {@link GlobalNotificationButton} — links to app settings. */
export function GlobalSettingsButton({ className }: { className?: string }) {
  const role = useAuthStore((s) => s.role);
  const href = isOwnerRole(role) ? '/settings?tab=owner_users' : '/settings';

  return (
    <Link
      href={href}
      prefetch
      data-tour-id="nav-settings"
      aria-label="Settings"
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)]',
        'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        className,
      )}
    >
      <Settings className="size-[17px]" strokeWidth={1.75} aria-hidden />
    </Link>
  );
}
