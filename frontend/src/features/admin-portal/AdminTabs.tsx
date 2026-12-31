'use client';

import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useNavCounts } from '@/features/call-review/api';
import { cn } from '@/lib/utils';
import { findNav, hasSubNav, hasTabs, type NavLink, type NavModule } from './nav';

// Lives apart from ui.tsx so the shared page headers can import it without a cycle.
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]';
const TRACK = 'inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)] p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
const SEG = cn('inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-[13px] font-medium leading-none transition-[background-color,color,box-shadow] duration-150', RING);
const ON = 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(15,23,42,0.10),0_0_0_1px_rgba(15,23,42,0.04)] dark:bg-[color:var(--s4)]';
const OFF = 'text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)] hover:text-[color:var(--t1)]';

/** The section whose tabs belong under this page's title. */
export function useTabbedModule(): NavModule | null {
  const nav = findNav(usePathname() ?? '');
  return nav?.link && hasTabs(nav.module) ? nav.module : null;
}

/** In-page switch that matches the section tabs. */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, ReactNode][] }) {
  return (
    <div role="group" aria-label={label} className={cn(TRACK, 'w-fit shrink-0')}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} className={cn(SEG, id === value ? ON : OFF)}>{text}</button>
      ))}
    </div>
  );
}

function Tabs({ module: m, className }: { module: NavModule; className?: string }) {
  const link = findNav(usePathname() ?? '', useSearchParams()?.toString() ?? '')?.link;
  const { data: counts } = useNavCounts(true);
  const track = useRef<HTMLElement>(null);
  useEffect(() => {
    // Keep the current tab in view on narrow screens without scrolling the page.
    const el = track.current;
    const on = el?.querySelector<HTMLElement>('[aria-current]');
    if (el && on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [link?.href]);
  const flags: Record<string, [number | undefined, string, string]> = {
    '/admin/calls': [counts?.flagged_calls, 'flagged', 'to review'],
    '/admin/calls/deal-risk': [counts?.deals_at_risk, 'at_risk', 'at risk'],
  };
  return (
    <nav ref={track} aria-label={m.label} className={cn(TRACK, 'relative flex w-fit', className)}>
      {m.links.map((l) => {
        const on = l.href === link?.href;
        const [n, filter, what] = flags[l.href] ?? [];
        return (
          <Link key={l.href} href={n && !on ? `${l.href}?filter=${filter}` : l.href} aria-current={on ? 'page' : undefined} className={cn(SEG, on ? ON : OFF)}>
            {l.label}
            {n ? (
              <span className="rounded-full bg-[color:var(--rt)] px-1.5 py-[3px] text-[11px] font-medium tabular-nums text-[color:var(--r)]">
                {n}<span className="sr-only"> {what}</span>
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Stands in for the side panel on small screens. */
function Picker({ module: m, link, className }: { module: NavModule; link: NavLink; className?: string }) {
  const router = useRouter();
  const Icon = link.icon ?? m.icon;
  return (
    <div className={cn('md:hidden', className)}>
      <DropdownMenu>
        <DropdownMenuTrigger className={cn('flex h-10 w-full items-center gap-2 rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s1)] px-3 text-[13px] font-medium text-[color:var(--t1)]', RING)}>
          <Icon className="size-4 text-[color:var(--blue)]" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-left"><span className="font-normal text-[color:var(--t3)]">{m.label} / </span>{link.label}</span>
          <ChevronDown className="size-4 text-[color:var(--t3)]" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-[120] max-h-[60dvh] w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto">
          {m.links.map((l) => {
            const I = l.icon ?? m.icon;
            return (
              <DropdownMenuItem key={l.href} onSelect={() => router.push(l.href)} className={cn('gap-2 text-[13px]', l.href === link.href && 'font-semibold')}>
                <I className="size-4 text-[color:var(--t3)]" aria-hidden />{l.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Navigation between the pages of the current admin section. Renders nothing elsewhere. */
export function AdminTabs({ className }: { className?: string }) {
  const nav = findNav(usePathname() ?? '');
  if (!nav?.link || nav.module.links.length < 2) return null;
  if (hasSubNav(nav.module)) return <Picker module={nav.module} link={nav.link} className={className} />;
  return <Suspense fallback={<div className={cn('h-9', className)} />}><Tabs module={nav.module} className={className} /></Suspense>;
}

/** Shared header for every tabbed admin page, so the title and tabs hold still while switching. */
export function TabbedHeader({ module: m, title, intro = m.intro, actions, className }: { module: NavModule; title?: ReactNode; intro?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <header className={cn('sn-coaching w-full min-w-0 pb-5 pt-6', className)}>
      <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="flex min-h-8 items-center text-[color:var(--t1)]">{title ?? m.label}</h1>
          {intro ? <p className="text-[13px] leading-5 text-[color:var(--t2)]">{intro}</p> : null}
        </div>
        {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <AdminTabs className="mt-4" />
    </header>
  );
}
