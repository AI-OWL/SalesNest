'use client';

import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlobalNotificationButton } from './GlobalNotificationButton';
import { GlobalSettingsButton } from './GlobalSettingsButton';
import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton';
import { useWorkspaceLightThemeOnly } from '@/components/theme/AdminWorkspaceLightTheme';
import { useAuthStore } from '@/store/authStore';

/**
 * Account utility controls — notifications, theme, settings, sign-out.
 */
export function GlobalChromeActions({
  className,
  showAccountControls = false,
  variant = 'floating',
  collapsed = false,
}: {
  className?: string;
  showAccountControls?: boolean;
  variant?: 'floating' | 'sidebar';
  collapsed?: boolean;
}) {
  const pathname = usePathname() ?? '';
  const onSettings = pathname === '/settings' || pathname.startsWith('/settings/');
  const { role, signOut } = useAuthStore();
  const lightOnly = useWorkspaceLightThemeOnly();
  const repNotificationsPage = role === 'salesrep';

  return (
    <div
      data-tour-id="global-chrome"
      className={cn(
        'flex items-center gap-0.5 p-1',
        variant === 'floating' &&
          'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/95 shadow-[0_4px_18px_-8px_rgba(0,0,0,0.35)] backdrop-blur-md',
        variant === 'sidebar' && !collapsed && 'w-full justify-between border-0 bg-transparent px-0.5',
        collapsed && 'flex-col gap-1 border-0 bg-transparent p-0',
        className,
      )}
    >
      <GlobalNotificationButton linkToInbox={repNotificationsPage} />
      {showAccountControls && !lightOnly ? (
        <ThemeToggleButton
          className="size-9 rounded-xl hover:bg-[color:var(--s3)]"
          iconClassName="size-[17px]"
          iconStrokeWidth={1.75}
        />
      ) : null}
      {showAccountControls || !onSettings ? <GlobalSettingsButton /> : null}
      {showAccountControls ? (
        <button
          type="button"
          aria-label="Log out"
          title="Log out"
          onClick={() => void signOut('/auth/login')}
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)]',
            'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
          )}
        >
          <LogOut className="size-[17px]" strokeWidth={1.75} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
