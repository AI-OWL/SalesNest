'use client';

import { Suspense, useState, forwardRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SettingsMenuPanel } from '@/components/settings/SettingsMenuPanel';
import type { TabId } from '@/components/settings/settings-menu-config';
import { cn } from '@/lib/utils';

export interface AccountSettingsSectionProps {
  isExpanded: boolean;
  displayName: string;
  roleLabel: string;
  showAvatar: boolean;
  avatarUrl?: string;
  onAvatarError: () => void;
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

  const activeTab: TabId | null =
    pathname === '/settings' ? ((searchParams.get('tab') || 'profile') as TabId) : null;

  const panel = (
    <SettingsMenuPanel
      activeTab={activeTab}
      onSelectTab={(tab) => {
        router.push(`/settings?tab=${tab}`, { scroll: false });
      }}
      onClose={() => setOpen(false)}
    />
  );

  if (!props.isExpanded) {
    return (
      <div className="flex flex-col items-center gap-1.5 py-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <ProfileTriggerCollapsed
              displayName={props.displayName}
              showAvatar={props.showAvatar}
              avatarUrl={props.avatarUrl}
              onAvatarError={props.onAvatarError}
            />
          </PopoverTrigger>
          <PopoverContent
            side="right"
            align="end"
            className="w-[min(calc(100vw-1.5rem),18rem)] p-0 overflow-hidden"
          >
            {panel}
          </PopoverContent>
        </Popover>
        <ThemeToggle />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <ProfileTriggerExpanded
            displayName={props.displayName}
            roleLabel={props.roleLabel}
            showAvatar={props.showAvatar}
            avatarUrl={props.avatarUrl}
            onAvatarError={props.onAvatarError}
          />
        </PopoverTrigger>
        <PopoverContent
          side="right"
          align="end"
          className="w-[min(calc(100vw-1.5rem),18rem)] p-0 overflow-hidden"
        >
          {panel}
        </PopoverContent>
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
