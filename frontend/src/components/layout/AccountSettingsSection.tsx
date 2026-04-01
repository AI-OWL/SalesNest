'use client';

import { Suspense, useState, forwardRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SettingsMenuPanel } from '@/components/settings/SettingsMenuPanel';
import { normalizeSettingsTabQuery, type TabId } from '@/components/settings/settings-menu-config';
import { cn } from '@/lib/utils';

export interface AccountSettingsSectionProps {
  isExpanded: boolean;
  displayName: string;
  roleLabel: string;
  showAvatar: boolean;
  avatarUrl?: string;
  onAvatarError: () => void;
  /** Keeps the settings popover inside the left sidebar (Radix collision boundary). */
  popoverCollisionBoundary?: HTMLElement | null;
  /** Unread count for the Notifications row (matches former sidebar badge). */
  unreadNotificationCount?: number;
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
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border text-sm font-bold text-white"
          style={{ background: 'var(--sn-red)' }}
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
        <p className="truncate text-[13px] font-semibold leading-tight text-foreground" title={displayName}>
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
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-xs font-bold text-white"
          style={{ background: 'var(--sn-red)' }}
        >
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

function AccountSettingsSectionWithParams(props: AccountSettingsSectionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const { popoverCollisionBoundary, unreadNotificationCount = 0, ...sectionProps } = props;

  const settingsTab = normalizeSettingsTabQuery(searchParams.get('tab'));

  const activeTab: TabId | null = pathname === '/settings' ? settingsTab : null;

  const notificationsRowActive =
    pathname === '/notifications' || (pathname === '/settings' && settingsTab === 'notifications');

  const panel = (
    <SettingsMenuPanel
      activeTab={activeTab}
      notificationsRowActive={notificationsRowActive}
      onSelectTab={(tab) => {
        if (tab === 'notifications') {
          router.push('/notifications', { scroll: false });
        } else {
          router.push(`/settings?tab=${tab}`, { scroll: false });
        }
      }}
      onClose={() => setOpen(false)}
      unreadNotificationCount={unreadNotificationCount}
    />
  );

  const popoverContentProps = {
    side: 'top' as const,
    align: 'start' as const,
    sideOffset: 6,
    collisionPadding: 8,
    ...(popoverCollisionBoundary ? { collisionBoundary: popoverCollisionBoundary } : {}),
    className:
      'flex flex-col min-h-0 p-0 overflow-hidden w-[min(12.25rem,var(--radix-popover-content-available-width,12.25rem))] max-h-[min(85vh,var(--radix-popover-content-available-height,520px))]',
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
        <ThemeToggle />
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
      <ThemeToggle className="!h-8 !w-8 !min-w-[2rem] [&_svg]:!h-4 [&_svg]:!w-4" />
    </div>
  );
}

function AccountSettingsSectionFallback(props: AccountSettingsSectionProps) {
  const router = useRouter();
  const go = () => router.push('/settings?tab=profile');

  if (!props.isExpanded) {
    return (
      <div className="flex flex-col items-center gap-1.5 py-1">
        <ProfileTriggerCollapsed
          displayName={props.displayName}
          showAvatar={props.showAvatar}
          avatarUrl={props.avatarUrl}
          onAvatarError={props.onAvatarError}
          onClick={go}
        />
        <ThemeToggle />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <ProfileTriggerExpanded
        displayName={props.displayName}
        roleLabel={props.roleLabel}
        showAvatar={props.showAvatar}
        avatarUrl={props.avatarUrl}
        onAvatarError={props.onAvatarError}
        onClick={go}
      />
      <ThemeToggle className="!h-8 !w-8 !min-w-[2rem] [&_svg]:!h-4 [&_svg]:!w-4" />
    </div>
  );
}

export function AccountSettingsSection(props: AccountSettingsSectionProps) {
  return (
    <Suspense fallback={<AccountSettingsSectionFallback {...props} />}>
      <AccountSettingsSectionWithParams {...props} />
    </Suspense>
  );
}
