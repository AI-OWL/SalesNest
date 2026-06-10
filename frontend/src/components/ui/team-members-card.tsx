'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Search, UserPlus, UsersRound } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { WorkspaceTeammate } from '@/components/ui/stacked-list';
import { cn } from '@/lib/utils';

export type TeamMembersCardProps = {
  members: WorkspaceTeammate[];
  className?: string;
  /** Footer link for roster management */
  manageHref?: string;
  /** Icon button navigates here (invite / add) */
  inviteHref?: string;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0]!)
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** Stagger only list rows (same pattern as StockPortfolioCard section lists). */
const listVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.06, delayChildren: 0.04 },
  },
} as const;

const rowVariants = {
  hidden: { y: 8, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { type: 'spring', stiffness: 380, damping: 32 },
  },
} as const;

function TeamMemberRow({ member }: { member: WorkspaceTeammate }) {
  return (
    <motion.li variants={rowVariants} className="list-none">
      {/* Row pattern aligned with StockCard: elevated surface + hover scale + shadow (see `stock-card.tsx`). */}
      <motion.div
        whileHover={{ scale: 1.022, transition: { duration: 0.2 } }}
        className={cn(
          'group/row flex w-full max-w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm transition-shadow',
          'hover:shadow-md',
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar className="size-10 shrink-0 after:hidden">
            <AvatarImage src={member.avatar} alt="" className="object-cover" />
            <AvatarFallback className="bg-muted text-[11px] font-semibold text-muted-foreground">
              {initials(member.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <Link
              href="#"
              className={cn(
                'block truncate font-semibold leading-tight text-foreground transition-colors duration-150',
                'hover:text-primary group-hover/row:text-primary',
              )}
              onClick={(e) => e.preventDefault()}
            >
              {member.name}
            </Link>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {member.role} · {member.status}
            </p>
          </div>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium tabular-nums leading-none',
            member.online
              ? 'border-green-500/35 bg-green-500/10 text-green-600 dark:text-green-400'
              : 'border-border bg-transparent text-muted-foreground',
          )}
        >
          <span
            className={cn('size-1.5 shrink-0 rounded-full', member.online ? 'bg-green-500' : 'bg-muted-foreground/60')}
            aria-hidden
          />
          {member.online ? 'Online' : 'Away'}
        </span>
      </motion.div>
    </motion.li>
  );
}

/**
 * Team roster card — layout and motion pattern aligned with `StockPortfolioCard`-style surfaces:
 * header → scrollable list (staggered rows) → footer. Uses workspace tokens (`--s2`, `--t1`, …).
 */
export function TeamMembersCard({
  members,
  className,
  manageHref = '/settings',
  inviteHref = '/team/invite',
}: TeamMembersCardProps) {
  const [query, setQuery] = React.useState('');

  const activeCount = React.useMemo(() => members.filter((m) => m.online).length, [members]);
  const totalCount = members.length;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = [...members].sort((a, b) => Number(b.online) - Number(a.online));
    if (!q) return base;
    return base.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.status.toLowerCase().includes(q),
    );
  }, [members, query]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm',
        className,
      )}
    >
      <div className="shrink-0 flex-col gap-4 border-b border-border px-5 py-4 sm:flex sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-primary">
              <UsersRound className="size-4" aria-hidden />
            </span>
            <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-foreground">Team members</h3>
            <span className="rounded-full border border-border bg-muted/80 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              {activeCount} active
            </span>
          </div>
          <p className="mt-1 max-w-[42ch] text-[11px] leading-snug text-muted-foreground">
            {totalCount} teammates sorted by availability.
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-col gap-2 sm:max-w-[min(100%,340px)] sm:flex-1 sm:flex-row sm:justify-end">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team"
              className="h-9 rounded-lg border-border bg-background pl-9 text-[13px] text-foreground placeholder:text-muted-foreground"
              aria-label="Search teammates"
            />
          </div>
          <Button type="button" variant="outline" size="icon" asChild aria-label="Invite teammate">
            <Link href={inviteHref}>
              <UserPlus className="size-4" strokeWidth={2} />
            </Link>
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-muted/20 px-4 py-4 sm:px-5',
          '[scrollbar-color:hsl(var(--border))_transparent]',
        )}
      >
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No teammates match your search.</p>
        ) : (
          <motion.ul variants={listVariants} initial="hidden" animate="visible" className="flex flex-col gap-3">
            {filtered.map((m) => (
              <TeamMemberRow key={m.id} member={m} />
            ))}
          </motion.ul>
        )}
      </div>

      <div className="flex shrink-0 justify-between gap-3 border-t border-border px-5 py-3">
        <p className="m-0 text-[11px] text-muted-foreground">{activeCount} online now</p>
        <Link
          href={manageHref}
          className="text-[12px] font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          Manage roster
        </Link>
      </div>
    </motion.div>
  );
}
