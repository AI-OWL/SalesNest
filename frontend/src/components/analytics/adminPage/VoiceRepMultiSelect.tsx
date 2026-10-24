'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown, Search, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { voiceCompareColor } from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

export type VoiceRepOption = {
  userId: string;
  name: string;
  email?: string | null;
  initials: string;
  sessionCount?: number;
};

function initialsFrom(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';
}

export function toVoiceRepOption(row: {
  user_id: string;
  full_name?: string | null;
  email?: string | null;
  session_count?: number;
}): VoiceRepOption {
  const name = row.full_name?.trim() || row.email?.trim() || 'Rep';
  return {
    userId: row.user_id,
    name,
    email: row.email ?? null,
    initials: initialsFrom(name),
    sessionCount: row.session_count,
  };
}

export function VoiceRepMultiSelect({
  options,
  selectedIds,
  onChange,
  maxSelect = 8,
  disabled,
  showChips = true,
  className,
}: {
  options: VoiceRepOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  maxSelect?: number;
  disabled?: boolean;
  /** Selected rep pills under the trigger; off keeps the header compact. */
  showChips?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = useMemo(
    () => options.filter((o) => selectedIds.includes(o.userId)),
    [options, selectedIds],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        (o.email || '').toLowerCase().includes(q),
    );
  }, [options, query]);

  const label =
    selected.length === 0
      ? 'Select reps'
      : selected.length === 1
        ? selected[0]!.name
        : `${selected.length} reps`;

  const toggle = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
      return;
    }
    if (selectedIds.length >= maxSelect) return;
    onChange([...selectedIds, id]);
  };

  const selectAllVisible = () => {
    const ids = filtered.slice(0, maxSelect).map((o) => o.userId);
    onChange(ids);
  };

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || options.length === 0}
            className="h-9 w-full min-w-[11rem] max-w-[18rem] justify-between gap-2 border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm font-medium text-[color:var(--t2)]"
            aria-label="Select reps to compare"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <Users className="size-3.5 shrink-0 opacity-70" aria-hidden />
              <span className="truncate">{label}</span>
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
          <div className="flex items-center gap-2 border-b px-2.5 py-2">
            <Search className="size-3.5 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your reps…"
              className="h-7 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5 text-[11px] text-muted-foreground">
            <button
              type="button"
              className="font-medium text-foreground/80 hover:underline"
              onClick={selectAllVisible}
            >
              Select up to {maxSelect}
            </button>
            {selectedIds.length > 0 ? (
              <button
                type="button"
                className="font-medium text-foreground/80 hover:underline"
                onClick={() => onChange([])}
              >
                Clear
              </button>
            ) : null}
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">No reps found</p>
            ) : (
              filtered.map((person) => {
                const checked = selectedIds.includes(person.userId);
                const atCap = !checked && selectedIds.length >= maxSelect;
                const colorIdx = checked
                  ? selectedIds.indexOf(person.userId)
                  : options.findIndex((o) => o.userId === person.userId);
                return (
                  <button
                    key={person.userId}
                    type="button"
                    disabled={atCap}
                    onClick={() => toggle(person.userId)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/70',
                      checked && 'bg-muted/50',
                      atCap && 'opacity-40',
                    )}
                  >
                    <Checkbox checked={checked} className="pointer-events-none" tabIndex={-1} />
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                      style={{ backgroundColor: voiceCompareColor(Math.max(0, colorIdx)) }}
                    >
                      {person.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {person.name}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {person.sessionCount != null
                          ? `${person.sessionCount} session${person.sessionCount === 1 ? '' : 's'}`
                          : person.email || 'Rep'}
                      </span>
                    </span>
                    {checked ? <Check className="size-3.5 shrink-0 text-foreground/70" /> : null}
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t px-2.5 py-1.5 text-[11px] text-muted-foreground">
            {selectedIds.length}/{maxSelect} selected · compare sessions, scores, and mix
          </div>
        </PopoverContent>
      </Popover>

      {showChips && selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((person, i) => (
            <span
              key={person.userId}
              className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] py-0.5 pl-1 pr-1.5 text-xs"
            >
              <span
                className="flex size-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                style={{ backgroundColor: voiceCompareColor(i) }}
              >
                {person.initials}
              </span>
              <span className="max-w-[8rem] truncate font-medium text-[color:var(--t1)]">
                {person.name}
              </span>
              <button
                type="button"
                aria-label={`Remove ${person.name}`}
                className="rounded-full p-0.5 text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                onClick={() => onChange(selectedIds.filter((id) => id !== person.userId))}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
