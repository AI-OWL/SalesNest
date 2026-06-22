'use client';

import { useState, forwardRef } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, LogOut, Settings, User, Plug } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuthStore } from '@/store/authStore';
import { useSettingsModalStore } from '@/store/settingsModalStore';
import { SALES_REP_CONNECTED_APPS_PATH } from '@/components/settings/settings-menu-config';
import { cn } from '@/lib/utils';

export interface AccountSettingsSectionProps {
  isExpanded: boolean;
  displayName: string;
  roleLabel: string;
  showAvatar: boolean;
  avatarUrl?: string;
  onAvatarError: () => void;
  /** Keeps the popover inside the left sidebar (Radix collision boundary). */
  popoverCollisionBoundary?: HTMLElement | null;
}

type TriggerVisualProps = Omit<AccountSettingsSectionProps, 'isExpanded'>;

/** forwardRef required so Radix PopoverTrigger (asChild) can attach ref + props to the real button. */
const ProfileTriggerExpanded = forwardRef<
  HTMLButtonElement,
  TriggerVisualProps & { onClick?: () => void }
>(function ProfileTriggerExpanded(
  { displayName, roleLabel, showAvatar, avatarUrl, onAvatarError, onClick },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 py-1 text-left transition-colors',
        'hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
      )}
    >
      {showAvatar && avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={displayName}
          width={40}
          height={40}
          className="h-10 w-10 shrink-0 rounded-full border border-border object-cover"
          onError={onAvatarError}
        />
      ) : (
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary text-sm font-bold text-primary-foreground shadow-[0_0_16px_hsl(var(--primary)/0.35)]"
          aria-hidden
        >
          {displayName
            .split(' ')
            .map((n: string) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2)}
        </div>
      )}
      <div className="min-w-0 flex-1 overflow-hidden">
        <p
          className="line-clamp-2 break-words text-[13px] font-semibold leading-snug text-foreground"
          title={displayName}
        >
          {displayName}
        </p>
        <p
          className="mt-0.5 truncate text-[11px] leading-tight"
          style={{ color: 'var(--sn-text-2)' }}
          title={roleLabel}
        >
          {roleLabel}
        </p>
      </div>
    </button>
  );
});

const ProfileTriggerCollapsed = forwardRef<
  HTMLButtonElement,
  Pick<TriggerVisualProps, 'displayName' | 'showAvatar' | 'avatarUrl' | 'onAvatarError'> & {
    onClick?: () => void;
  }
>(function ProfileTriggerCollapsed(
  { displayName, showAvatar, avatarUrl, onAvatarError, onClick },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      title={displayName}
      aria-label={`Account menu for ${displayName}`}
      className={cn(
        'rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
      )}
    >
      {showAvatar && avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt=""
          width={32}
          height={32}
          className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
          onError={onAvatarError}
        />
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary text-xs font-bold text-primary-foreground shadow-[0_0_12px_hsl(var(--primary)/0.35)]">
          {displayName
            .split(' ')
            .map((n: string) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2)}
        </div>
      )}
    </button>
  );
});

function compactRowClass() {
  return cn(
    'w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors',
    'text-muted-foreground hover:bg-muted/80 hover:text-foreground'
  );
}

export function AccountSettingsSection(props: AccountSettingsSectionProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { signOut, role } = useAuthStore();
  const isSalesRep = role === 'salesrep';
  const openSettingsModal = useSettingsModalStore((s) => s.openModal);
  const { popoverCollisionBoundary, ...sectionProps } = props;

  const close = () => setOpen(false);

  const panel = (
    <nav className="flex flex-col gap-0.5 p-1" aria-label="Account menu">
      <button
        type="button"
        className={compactRowClass()}
        onClick={() => {
          close();
          router.push('/profile', { scroll: false });
        }}
      >
        <User className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        <span className="flex-1 truncate">View Profile</span>
      </button>
      <button
        type="button"
        className={compactRowClass()}
        onClick={() => {
          close();
          openSettingsModal('profile');
        }}
      >
        <Settings className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        <span className="flex-1 truncate">Settings</span>
      </button>
      {isSalesRep ? (
        <button
          type="button"
          className={compactRowClass()}
          onClick={() => {
            close();
            router.push(SALES_REP_CONNECTED_APPS_PATH, { scroll: false });
          }}
        >
          <Plug className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
          <span className="flex-1 truncate">Connected apps</span>
        </button>
      ) : null}
      <button
        type="button"
        className={compactRowClass()}
        onClick={() => {
          close();
          router.push('/notifications', { scroll: false });
        }}
      >
        <Bell className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        <span className="flex-1 truncate text-left">Notifications</span>
      </button>
      <div className="my-1 h-px bg-border" role="separator" />
      <button
        type="button"
        className={cn(
          'w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors',
          'text-destructive hover:bg-destructive/10'
        )}
        onClick={() => {
          close();
          void signOut('/auth/login');
        }}
      >
        <LogOut className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">Log out</span>
      </button>
    </nav>
  );

  const popoverContentProps = {
    side: 'top' as const,
    align: 'start' as const,
    sideOffset: 6,
    collisionPadding: 8,
    ...(popoverCollisionBoundary ? { collisionBoundary: popoverCollisionBoundary } : {}),
    className:
      'p-0 overflow-hidden w-[min(11.5rem,var(--radix-popover-content-available-width,11.5rem))]',
  };

  if (!sectionProps.isExpanded) {
    return (
      <div className="flex flex-col items-center gap-1.5 py-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <ProfileTriggerCollapsed
              displayName={sectionProps.displayName}
              showAvatar={sectionProps.showAvatar}
              avatarUrl={sectionProps.avatarUrl}
              onAvatarError={sectionProps.onAvatarError}
            />
          </PopoverTrigger>
          <PopoverContent {...popoverContentProps}>{panel}</PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 w-full items-center gap-0.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <ProfileTriggerExpanded
            displayName={sectionProps.displayName}
            roleLabel={sectionProps.roleLabel}
            showAvatar={sectionProps.showAvatar}
            avatarUrl={sectionProps.avatarUrl}
            onAvatarError={sectionProps.onAvatarError}
          />
        </PopoverTrigger>
        <PopoverContent {...popoverContentProps}>{panel}</PopoverContent>
      </Popover>
    </div>
  );
}

