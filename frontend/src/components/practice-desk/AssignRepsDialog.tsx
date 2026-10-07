'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Search, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fetchAnalyticsSearchableMembers, type AnalyticsSearchableMemberRow } from '@/features/hatch-admin/api';

export function AssignRepsDialog({
  open,
  onOpenChange,
  title,
  busy,
  onAssign,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  busy: boolean;
  onAssign: (repIds: string[]) => void;
}) {
  const [members, setMembers] = useState<AnalyticsSearchableMemberRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open || members) return;
    let cancelled = false;
    void fetchAnalyticsSearchableMembers().then((result) => {
      if (cancelled) return;
      if (result.error || !result.data) {
        setLoadError(result.error || 'Could not load your team.');
        return;
      }
      setMembers(result.data.members);
    });
    return () => {
      cancelled = true;
    };
  }, [open, members]);

  useEffect(() => {
    if (!open) {
      setPicked(new Set());
      setQuery('');
    }
  }, [open]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = members ?? [];
    if (!needle) return rows;
    return rows.filter((row) => `${row.full_name ?? ''} ${row.email ?? ''}`.toLowerCase().includes(needle));
  }, [members, query]);

  const allPicked = visible.length > 0 && visible.every((row) => picked.has(row.user_id));

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setPicked((current) => {
      const next = new Set(current);
      for (const row of visible) {
        if (allPicked) next.delete(row.user_id);
        else next.add(row.user_id);
      }
      return next;
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[80vh] flex-col gap-4 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Assign to reps</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {title} becomes a Training Hub scenario on each rep&apos;s list. Their scores show up in your analytics.
          </DialogDescription>
        </DialogHeader>

        <label className="flex items-center gap-2 rounded-lg bg-[var(--s2)] px-3 py-2">
          <Search className="h-4 w-4 text-[color:var(--t3)]" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your team"
            aria-label="Search your team"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loadError ? <p className="py-6 text-center text-sm text-[color:var(--t3)]">{loadError}</p> : null}
          {!members && !loadError ? (
            <p className="flex items-center justify-center gap-2 py-6 text-sm text-[color:var(--t3)]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading your team…
            </p>
          ) : null}
          {members && !visible.length ? (
            <p className="py-6 text-center text-sm text-[color:var(--t3)]">No teammates match.</p>
          ) : null}
          {visible.length ? (
            <ul className="flex flex-col">
              <li>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm font-medium hover:bg-[var(--s2)]"
                >
                  <Tick on={allPicked} />
                  {allPicked ? 'Clear all' : `Select all (${visible.length})`}
                </button>
              </li>
              {visible.map((row) => (
                <li key={row.user_id}>
                  <button
                    type="button"
                    onClick={() => toggle(row.user_id)}
                    aria-pressed={picked.has(row.user_id)}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[var(--s2)]"
                  >
                    <Tick on={picked.has(row.user_id)} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{row.full_name || row.email || 'Teammate'}</span>
                      {row.full_name && row.email ? (
                        <span className="block truncate text-xs text-[color:var(--t3)]">{row.email}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <button
          type="button"
          disabled={!picked.size || busy}
          onClick={() => onAssign(Array.from(picked))}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--blue)] px-4 text-sm font-medium text-white disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
          {picked.size ? `Assign to ${picked.size} ${picked.size === 1 ? 'rep' : 'reps'}` : 'Pick reps to assign'}
        </button>
      </DialogContent>
    </Dialog>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
        on ? 'border-[color:var(--blue)] bg-[var(--blue)] text-white' : 'border-[color:var(--line)]',
      )}
    >
      {on ? <Check className="h-3 w-3" /> : null}
    </span>
  );
}
