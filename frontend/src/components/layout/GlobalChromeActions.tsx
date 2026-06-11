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
    <div
      data-tour-id="global-chrome"
      className={cn(
        'flex items-center gap-0.5 rounded-2xl bg-[color:var(--s2)]/95 p-1',
        'ring-1 ring-inset ring-white/[0.1] shadow-[0_8px_28px_-12px_rgba(0,0,0,0.45)]',
        className,
      )}
    >
      <GlobalNotificationButton />
      {!onSettings ? <GlobalSettingsButton /> : null}
    </div>
  );
}
