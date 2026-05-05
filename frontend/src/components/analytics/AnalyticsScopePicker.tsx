'use client';

import { useMemo, useState } from 'react';
import { Building2, Check, ChevronDown, Search, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export type ScopeTeam = { id: string; label: string };
export type ScopeMember = { teamId: string; name: string };

type Props = {
  teams: ScopeTeam[];
  members: ScopeMember[];
  teamId: string;
  /** Full name when drilling to one person; `null` = entire selected team */
  memberName: string | null;
  onScopeChange: (next: { teamId: string; memberName: string | null }) => void;
  className?: string;
};

type Row =
  | { kind: 'team'; teamId: string; label: string; search: string }
  | { kind: 'member'; teamId: string; name: string; search: string };

export function AnalyticsScopePicker({
  teams,
  members,
  teamId,
  memberName,
  onScopeChange,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const rows = useMemo<Row[]>(() => {
    const teamRows: Row[] = teams.map((t) => ({
      kind: 'team' as const,
      teamId: t.id,
      label: `${t.label} — entire team`,
      search: `${t.label} entire team all`.toLowerCase(),
    }));
    const memberRows: Row[] = members.map((m) => {
      const tl = teams.find((x) => x.id === m.teamId)?.label ?? m.teamId;
      return {
        kind: 'member' as const,
        teamId: m.teamId,
        name: m.name,
        search: `${m.name} ${tl}`.toLowerCase(),
      };
    });
    return [...teamRows, ...memberRows];
  }, [teams, members]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.search.includes(q));
  }, [rows, query]);

  const teamLabel = teams.find((t) => t.id === teamId)?.label ?? 'Team';
  const triggerTitle = memberName ?? teamLabel;
  const triggerSubtitle = memberName ? teamLabel : 'Entire team';

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-left shadow-none',
            'transition-[border-color,background,box-shadow] duration-200',
            'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,var(--s2)_45%)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--blue)_45%,transparent)]',
            'sm:min-w-[220px] sm:max-w-[280px]',
            className,
          )}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Analytics scope: team or member"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold leading-tight text-[color:var(--t1)]">
              {triggerTitle}
            </span>
            <span className="mt-0.5 block truncate text-[11px] font-medium text-[color:var(--t3)]">{triggerSubtitle}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-[min(100vw-2rem,22rem)] gap-0 overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-xl ring-0"
      >
        <div className="border-b border-[color:var(--line2)] px-3 py-2.5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
            Team or person
          </p>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search teams or people"
              className={cn(
                'h-9 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]',
                'focus-visible:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] focus-visible:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
              )}
              autoComplete="off"
              autoCorrect="off"
            />
          </div>
        </div>
        <div className="max-h-[min(52vh,20rem)] overflow-y-auto overscroll-contain p-1.5 sn-scrollbar-none">
          {filtered.map((row) => {
            if (row.kind === 'team') {
              const selected = teamId === row.teamId && memberName === null;
              return (
                <button
                  key={`team:${row.teamId}`}
                  type="button"
                  onClick={() => {
                    onScopeChange({ teamId: row.teamId, memberName: null });
                    setOpen(false);
                    setQuery('');
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left text-[13px] transition-colors duration-150',
                    selected
                      ? 'bg-white/[0.08] text-[color:var(--t1)]'
                      : 'text-[color:var(--t2)] hover:bg-white/[0.05] hover:text-[color:var(--t1)]',
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-inset ring-[color:var(--line2)]">
                    <Building2 className="size-4 text-[color:var(--t3)]" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{row.label}</span>
                  </span>
                  {selected ? <Check className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden /> : null}
                </button>
              );
            }
            const selected = memberName === row.name && teamId === row.teamId;
            const tl = teams.find((x) => x.id === row.teamId)?.label ?? '';
            return (
              <button
                key={`member:${row.name}`}
                type="button"
                onClick={() => {
                  onScopeChange({ teamId: row.teamId, memberName: row.name });
                  setOpen(false);
                  setQuery('');
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left text-[13px] transition-colors duration-150',
                  selected
                    ? 'bg-white/[0.08] text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:bg-white/[0.05] hover:text-[color:var(--t1)]',
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-inset ring-[color:var(--line2)]">
                  <User className="size-4 text-[color:var(--t3)]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-[color:var(--t1)]">{row.name}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-[color:var(--t3)]">{tl}</span>
                </span>
                {selected ? <Check className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden /> : null}
              </button>
            );
          })}
          {filtered.length === 0 ? (
            <p className="px-2.5 py-8 text-center text-[12px] text-[color:var(--t3)]">No matches</p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
