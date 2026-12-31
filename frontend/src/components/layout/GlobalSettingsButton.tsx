'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Settings } from 'lucide-react';
import { ADMIN_NAV, findNav, moduleHome } from '@/features/admin-portal/nav';
import { cn } from '@/lib/utils';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';

/** Same chrome as {@link GlobalNotificationButton} — links to app settings. */
export function GlobalSettingsButton({ className }: { className?: string }) {
  const role = useAuthStore((s) => s.role);
  const pathname = usePathname() ?? '';
  const admin = role === 'admin' || (isOwnerRole(role) && pathname.startsWith('/admin'));
  const active = admin && findNav(pathname)?.module.id === 'settings';
  const href = admin
    ? moduleHome(ADMIN_NAV.find((m) => m.id === 'settings')!)
    : isOwnerRole(role) ? '/settings?tab=owner_users' : '/settings';

  return (
    <Link
      href={href}
      prefetch
      data-tour-id="nav-settings"
      aria-label="Settings"
      title="Settings"
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)]',
        'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
        active && 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]',
        className,
      )}
    >
      <Settings className="size-[17px]" strokeWidth={1.75} aria-hidden />
    </Link>
  );
}
