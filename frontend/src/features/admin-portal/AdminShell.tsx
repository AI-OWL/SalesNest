'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, LogOut, Plus, type LucideIcon } from 'lucide-react';
import { FOCUS_RING, useHuddleToast } from '@/components/overview/huddleUi';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { takeConsent } from '@/features/revenue/pendingConsent';
import { useAdminContext, useAdminRealtime, useIsLive } from './api';
import { useAuthStore } from '@/store/authStore';
import { PARENT_ICONS, type NavLink, type NavModule } from './nav';
import { adminPathFor } from './routes';
import { ToastContext } from './ui';

const CREATE: [string, string][] = [
  ['Training', '/library/create'],
  ['Buyer bot', '/admin/roleplay?new=1'],
  ['Drill assignment', '/admin/overview/assignments?new=1'],
  ['Knowledge', '/admin/knowledge/documents?new=1'],
  ['Scorecard', '/admin/knowledge/scorecards?new=1'],
  ['Team', '/admin/teams?tab=teams&create=1'],
  ['Invite rep', '/admin/teams/invites'],
  ['Ask Kota AI', '/admin/kota/create'],
];

const ITEM = cn('flex h-[34px] w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] transition-colors duration-150', FOCUS_RING, 'focus-visible:ring-offset-0');
const IDLE = 'text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--t1)_4%,transparent)] hover:text-[color:var(--t1)]';
const ACTIVE = 'bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)] font-medium text-[color:var(--t1)]';

/** Sends admins from old URLs to their /admin home. Returns true while that is happening. */
export function useAdminRedirect(pathname: string, enabled: boolean) {
  const router = useRouter();
  const moving = enabled && adminPathFor(pathname) !== null;
  useEffect(() => {
    if (!moving) return;
    const { pathname: p, search, hash } = window.location;
    const to = adminPathFor(p, search, hash);
    if (to) router.replace(to);
  }, [moving, pathname, router]);
  return moving;
}

export function AdminCreateMenu({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-tour-id="nav-new-course" aria-label="Create" title={collapsed ? 'Create' : undefined} className="sn-ni sn-ni--cta w-full text-left">
        <span className="sn-ni__icon"><Plus aria-hidden /></span>
        <span className="sn-ni__label hide-on-collapse">Create</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={collapsed ? 'right' : 'bottom'} align="start" sideOffset={collapsed ? 10 : 4} className="z-[120] w-52">
        {CREATE.map(([label, href]) => (
          <DropdownMenuItem key={href} asChild className="cursor-pointer text-[13px]"><Link href={href} onClick={onNavigate}>{label}</Link></DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AdminLiveStatus() {
  return useIsLive() ? (
    <p className="flex items-center gap-2 px-5 py-2 text-[12px] text-[color:var(--t3)]">
      <span className="size-1.5 rounded-full bg-[color:var(--g)]" aria-hidden /> Live updates on
    </p>
  ) : null;
}

const Glyph = ({ icon: Icon, on }: { icon?: LucideIcon; on?: boolean }) =>
  Icon ? <Icon className={cn('size-4 shrink-0 transition-colors', on ? 'text-[color:var(--sn-nav-active-icon)]' : 'text-[color:var(--t3)] group-hover:text-[color:var(--t2)]')} strokeWidth={1.75} aria-hidden /> : null;

/** Second panel beside the collapsed main sidebar, for modules with more than five pages. */
export function AdminSubNav({ module: m, current, hrefFor, badge }: { module: NavModule; current?: string; hrefFor: (l: NavLink) => string; badge: (l: NavLink) => ReactNode }) {
  const signOut = useAuthStore((s) => s.signOut);
  const inside = m.links.find((l) => l.href === current)?.parent;
  const [closed, setClosed] = useState<string | null>(null);
  useEffect(() => setClosed(null), [current]);
  const groups = [...new Set(m.links.map((l) => l.group ?? m.label))];

  const row = (l: NavLink, nested = false) => {
    const on = l.href === current;
    return (
      <li key={l.href}>
        <Link href={hrefFor(l)} aria-current={on ? 'page' : undefined} className={cn(ITEM, 'group', nested && 'h-8 gap-2 px-2 text-[13px]', on ? ACTIVE : IDLE)}>
          <Glyph icon={l.icon} on={on} />
          <span className="min-w-0 flex-1 truncate">{l.label}</span>
          {badge(l)}
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label={m.label} className="hidden h-full w-60 shrink-0 flex-col border-r border-[color:var(--line)] bg-[color:var(--s1)] md:flex">
      <p className="flex h-14 shrink-0 items-center gap-2 px-5 text-[15px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{m.label}</p>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2.5 pb-4 pt-1">
        {groups.map((g) => {
          const items = m.links.filter((l) => (l.group ?? m.label) === g);
          return (
            <div key={g} role="group" aria-label={g}>
              <p className="px-2.5 pb-1.5 text-[12px] font-medium text-[color:var(--t3)]">{g}</p>
              <ul className="flex flex-col gap-0.5">
                {items.map((l, i) => {
                  if (!l.parent) return row(l);
                  if (items[i - 1]?.parent === l.parent) return null;
                  const open = closed !== l.parent;
                  return (
                    <li key={l.parent}>
                      <button type="button" aria-expanded={open} onClick={() => setClosed(open ? l.parent! : null)} className={cn(ITEM, 'group', IDLE, inside === l.parent && 'font-medium text-[color:var(--t1)]')}>
                        <Glyph icon={PARENT_ICONS[l.parent]} on={!open && inside === l.parent} />
                        <span className="min-w-0 flex-1 truncate">{l.parent}</span>
                        <ChevronDown className={cn('size-4 text-[color:var(--t3)] transition-transform duration-200 motion-reduce:transition-none', !open && '-rotate-90')} aria-hidden />
                      </button>
                      {open ? (
                        <ul className="ml-[17px] mt-0.5 flex flex-col gap-0.5 border-l border-[color:color-mix(in_oklab,var(--t1)_12%,transparent)] pl-2">
                          {items.filter((x) => x.parent === l.parent).map((x) => row(x, true))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
                {m.id === 'settings' && g === 'Account' ? (
                  <li>
                    <button type="button" onClick={() => void signOut('/auth/login')} className={cn(ITEM, 'text-[color:var(--r)] hover:bg-[color:var(--rt)]')}>
                      <LogOut className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />Log out
                    </button>
                  </li>
                ) : null}
              </ul>
            </div>
          );
        })}
      </div>
      <AdminLiveStatus />
    </nav>
  );
}

/** Realtime updates and toasts for admin pages. The page keeps its tree position either way. */
export function AdminShell({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const { data: ctx } = useAdminContext(enabled);
  useAdminRealtime(enabled ? ctx?.org_id : undefined);
  const { show, node } = useHuddleToast();
  const router = useRouter();
  const signedIn = useAuthStore((s) => Boolean(s.user && s.session));
  useEffect(() => {
    const next = signedIn ? takeConsent() : null;
    if (next) router.replace(next);
  }, [signedIn, router]);
  return (
    <ToastContext.Provider value={show}>
      {enabled ? node : null}
      {children}
    </ToastContext.Provider>
  );
}
