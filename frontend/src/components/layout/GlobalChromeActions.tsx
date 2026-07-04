'use client';

import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlobalNotificationButton } from './GlobalNotificationButton';
import { GlobalSettingsButton } from './GlobalSettingsButton';
import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton';
import { useAuthStore } from '@/store/authStore';

/**
 * Admin utility controls shown together (replaces sidebar/footer utility icons).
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

  return (
    <div
      data-tour-id="global-chrome"
      className={cn(
        'flex items-center gap-1 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/92 p-1.5',
        variant === 'floating' && 'shadow-[0_10px_30px_-16px_rgba(0,0,0,0.58)] backdrop-blur-md',
        variant === 'sidebar' && 'w-full justify-center shadow-none backdrop-blur-none',
        collapsed && 'flex-col gap-1 rounded-xl p-1',
        className,
      )}
    >
      <GlobalNotificationButton />
      {showAccountControls ? (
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
