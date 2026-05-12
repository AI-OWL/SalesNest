'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { GlobalNotificationButton } from './GlobalNotificationButton';
import { GlobalSettingsButton } from './GlobalSettingsButton';

/**
 * Notification + settings controls shown together (replaces sidebar links).
 * Hides the settings control while already on `/settings` to avoid a no-op affordance.
 */
export function GlobalChromeActions({ className }: { className?: string }) {
  const pathname = usePathname() ?? '';
  const onSettings =
    pathname === '/settings' || pathname.startsWith('/settings/');

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <GlobalNotificationButton />
      {!onSettings ? <GlobalSettingsButton /> : null}
    </div>
  );
}
