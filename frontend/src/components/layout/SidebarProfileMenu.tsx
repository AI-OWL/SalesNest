'use client';

import Link from 'next/link';
import { Plug, Settings, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type SidebarProfileMenuProps = {
  displayName: string;
  roleLabel: string;
  initials: string;
  avatarUrl: string | null;
  showAvatar: boolean;
  collapsed: boolean;
  isAdmin: boolean;
  onAvatarError: () => void;
};

/**
 * Account menu opened from the sidebar avatar (TC-12).
 * Sign-out stays on the adjacent footer control — see Sidebar.tsx.
 */
export function SidebarProfileMenu({
  displayName,
  roleLabel,
  initials,
  avatarUrl,
  showAvatar,
  collapsed,
  isAdmin,
  onAvatarError,
}: SidebarProfileMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border-0 bg-transparent p-0 text-left',
            'cursor-pointer transition-opacity hover:opacity-80 sn-focus-ring',
            'data-[state=open]:opacity-100',
          )}
          aria-label={`Open ${displayName}'s account menu`}
          title="Account menu"
        >
          {showAvatar && avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- auth provider URL
            <img
              src={avatarUrl}
              alt=""
              className="size-6 shrink-0 rounded-full border border-[color:var(--line)] object-cover"
              width={24}
              height={24}
              onError={onAvatarError}
            />
          ) : (
            <div className="sn-sidebar__avatar" aria-hidden>
              {initials}
            </div>
          )}
          <div className="sn-sidebar__user-text hide-on-collapse">
            <p className="sn-sidebar__user-name">{displayName}</p>
            <p className="sn-sidebar__user-role">{roleLabel}</p>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={collapsed ? 'right' : 'top'}
        align="start"
        sideOffset={8}
        className="w-52 border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)]"
      >
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{displayName}</p>
          <p className="truncate text-[11px] font-medium text-[color:var(--t3)]">{roleLabel}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-[color:var(--line)]" />
        <DropdownMenuItem asChild className="cursor-pointer p-0 focus:bg-[color:var(--s2)]">
          <Link
            href="/profile"
            className="flex w-full items-center gap-2 px-2 py-1.5 text-[13px] text-[color:var(--t1)]"
          >
            <User className="size-4 shrink-0 opacity-80" aria-hidden />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer p-0 focus:bg-[color:var(--s2)]">
          <Link
            href="/settings"
            className="flex w-full items-center gap-2 px-2 py-1.5 text-[13px] text-[color:var(--t1)]"
          >
            <Settings className="size-4 shrink-0 opacity-80" aria-hidden />
            Settings
          </Link>
        </DropdownMenuItem>
        {isAdmin ? (
          <DropdownMenuItem asChild className="cursor-pointer p-0 focus:bg-[color:var(--s2)]">
            <Link
              href="/settings/integrations"
              className="flex w-full items-center gap-2 px-2 py-1.5 text-[13px] text-[color:var(--t1)]"
            >
              <Plug className="size-4 shrink-0 opacity-80" aria-hidden />
              Integrations
            </Link>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
