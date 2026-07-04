'use client';

import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlobalNotificationButton } from './GlobalNotificationButton';
import { GlobalSettingsButton } from './GlobalSettingsButton';
import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton';
import { useAuthStore } from '@/store/authStore';

const chromeIconButtonClass =
  'flex size-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]';

/**
 * Notifications, settings, theme, and logout controls in the sidebar chrome bar.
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
  const { signOut } = useAuthStore();
  const isSidebar = variant === 'sidebar';
  const showThemeAndLogout = isSidebar || showAccountControls;

  return (
    <div
      data-tour-id="global-chrome"
      className={cn(
        'flex items-center gap-1 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/92 p-1.5',
        variant === 'floating' && 'shadow-[0_10px_30px_-16px_rgba(0,0,0,0.58)] backdrop-blur-md',
        isSidebar && 'w-full justify-center shadow-none backdrop-blur-none',
        collapsed && 'flex-col gap-1 rounded-xl p-1',
        className,
      )}
    >
      <GlobalNotificationButton />
      {showThemeAndLogout ? (
        <ThemeToggleButton
          className="size-9 rounded-xl hover:bg-[color:var(--s3)]"
          iconClassName="size-[17px]"
          iconStrokeWidth={1.75}
        />
      ) : null}
      {!onSettings ? <GlobalSettingsButton /> : null}
      {showThemeAndLogout ? (
        <button
          type="button"
          aria-label="Log out"
          title="Log out"
          onClick={() => void signOut('/auth/login')}
          className={chromeIconButtonClass}
        >
          <LogOut className="size-[17px]" strokeWidth={1.75} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
