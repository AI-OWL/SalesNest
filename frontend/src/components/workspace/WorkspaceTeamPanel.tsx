'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, UserPlus } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge-2';
import { Button } from '@/components/ui/button-1';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardHeading,
  CardTitle,
  CardToolbar,
} from '@/components/ui/card-accent';
import { Input } from '@/components/ui/input';
import { DEMO_TEAMMATES, type WorkspaceTeammate } from '@/components/ui/stacked-list';
import { cn } from '@/lib/utils';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export type WorkspaceTeamPanelProps = {
  members?: WorkspaceTeammate[];
  className?: string;
};

export function WorkspaceTeamPanel({ members, className }: WorkspaceTeamPanelProps) {
  const [query, setQuery] = useState('');

  const roster = useMemo(
    () => (members && members.length > 0 ? members : DEMO_TEAMMATES),
    [members],
  );

  const activeCount = useMemo(() => roster.filter((m) => m.online).length, [roster]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = [...roster].sort((a, b) => Number(b.online) - Number(a.online));
    if (!q) return base;
    return base.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.status.toLowerCase().includes(q),
    );
  }, [roster, query]);

  return (
    <Card
      variant="accent"
      className={cn(
        'flex h-full min-h-0 w-full flex-col overflow-hidden border-[color:var(--line)] !bg-[color:var(--s4)] shadow-none ring-1 ring-black/10 dark:ring-white/10',
        '[&_[data-slot=card-accent-content]]:!bg-[color:var(--s2)] [&_[data-slot=card-accent-footer]]:!bg-[color:var(--s2)]',
        className,
      )}
    >
      <CardHeader className="shrink-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardHeading className="min-w-0 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-[color:var(--t1)]">Team members</CardTitle>
            <Badge appearance="light" variant="secondary" size="sm" className="tabular-nums">
              {activeCount}
            </Badge>
          </div>
          <CardDescription className="mt-1 max-w-[42ch] text-[11px] leading-snug text-[color:var(--t2)]">
            Search by name or role. Online teammates appear first.
          </CardDescription>
        </CardHeading>
        <CardToolbar className="w-full min-w-0 sm:w-auto sm:max-w-[min(100%,320px)] sm:flex-1 sm:justify-end">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 z-[1] size-4 -translate-y-1/2 text-[color:var(--t3)]"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search teammates…"
              className={
                'h-9 border-[color:var(--line2)] bg-[color:var(--s3)] pl-9 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-[color:color-mix(in_oklab\,var(--blue)_28%\,transparent)]'
              }
              aria-label="Search teammates"
            />
          </div>
          <Button
            type="button"
            mode="icon"
            variant="outline"
            size="sm"
            aria-label="Invite teammate"
            className={
              'border-[color:var(--line2)] text-[color:var(--t2)] focus-visible:ring-[color:color-mix(in_oklab\,var(--blue)_28%\,transparent)]'
            }
          >
            <UserPlus className="size-4" strokeWidth={2} />
          </Button>
        </CardToolbar>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col p-0">
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:px-5',
            '[scrollbar-color:hsl(var(--border))_transparent]',
          )}
        >
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-[color:var(--t3)]">No teammates match your search.</p>
          ) : (
            <ul className="divide-y divide-dashed divide-[color:var(--line)]">
              {filtered.map((m) => (
                <li key={m.id}>
                  <div
                    className={
                      'group/row flex items-center justify-between gap-3 rounded-[10px] px-1.5 py-2.5 transition-[background-color] duration-[120ms] ease-out sm:px-2 sm:py-3 hover:bg-[color:var(--s3)] focus-within:bg-[color:var(--s3)]'
                    }
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar className="size-9 shrink-0 after:hidden">
                        <AvatarImage src={m.avatar} alt="" className="object-cover" />
                        <AvatarFallback className="text-[10px]">{initials(m.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <Link
                          href="#"
                          className={
                            'truncate text-sm font-medium text-[color:var(--t1)] transition-colors duration-[120ms] ease-out hover:text-[color:var(--blue)] group-hover/row:text-[color:var(--blue)]'
                          }
                          onClick={(e) => e.preventDefault()}
                        >
                          {m.name}
                        </Link>
                        <p className="truncate text-xs text-[color:var(--t2)]">
                          {m.role} · {m.status}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center justify-center rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums leading-none',
                        m.online
                          ? 'border-[color:var(--gb)] bg-[color:var(--gt)] text-[color:var(--g)]'
                          : 'border-[color:color-mix(in_oklab\,var(--r)_30%\,transparent)] bg-[color:var(--rt)] text-[color:var(--r)]',
                      )}
                    >
                      {m.online ? 'Online' : 'Away'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>

      <CardFooter className="shrink-0 justify-center border-t border-[color:var(--line)] py-3">
        <Link
          href="/settings"
          className={
            'text-[12px] font-medium text-[color:var(--t2)] underline decoration-dashed decoration-1 underline-offset-4 transition-colors hover:text-[color:var(--blue)]'
          }
        >
          Manage roster & settings
        </Link>
      </CardFooter>
    </Card>
  );
}
