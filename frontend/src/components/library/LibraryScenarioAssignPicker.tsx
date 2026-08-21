'use client';

import { useMemo, useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import type { AnalyticsSearchableMemberRow } from '@/features/hatch-admin/api';
import { LibraryPrimaryCtaButton } from '@/components/library/libraryPrimaryCta';
import { cn } from '@/lib/utils';

function initials(name: string | null, email: string | null) {
  const src = (name || email || '?').trim();
  return src
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function LibraryScenarioAssignPicker({
  members,
  membersLoading,
  initialIds,
  submitting,
  submitLabel,
  onSubmit,
  onCancel,
  hideActions,
  onSelectionChange,
  practiceByUserId,
  appearance = 'default',
}: {
  members: AnalyticsSearchableMemberRow[];
  membersLoading: boolean;
  initialIds: string[];
  submitting: boolean;
  submitLabel: string;
  onSubmit: (ids: string[]) => void;
  onCancel?: () => void;
  hideActions?: boolean;
  onSelectionChange?: (ids: string[]) => void;
  practiceByUserId?: Record<string, { completed: boolean; best_score: number | null }>;
  appearance?: 'default' | 'hub';
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => [...initialIds]);
  const [searchRep, setSearchRep] = useState('');
  const hub = appearance === 'hub';

  const setIds = (next: string[] | ((prev: string[]) => string[])) => {
    setSelectedIds((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      onSelectionChange?.(resolved);
      return resolved;
    });
  };

  const filtered = useMemo(() => {
    const q = searchRep.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => `${m.full_name ?? ''} ${m.email ?? ''}`.toLowerCase().includes(q));
  }, [members, searchRep]);

  const allSelected = members.length > 0 && selectedIds.length === members.length;

  const toggle = (userId: string) =>
    setIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));

  return (
    <div className={cn(hub ? 'space-y-4' : 'space-y-3')}>
      {members.length > 0 ? (
        <div className="flex items-center gap-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]" />
            <input
              value={searchRep}
              onChange={(e) => setSearchRep(e.target.value)}
              placeholder="Search by name…"
              className={cn(
                'h-10 w-full rounded-xl pl-9 pr-3 text-[14px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]',
                hub
                  ? 'bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)] focus:ring-[color:var(--blue)]'
                  : 'border border-[color:var(--line2)] bg-[color:var(--s3)]/80 focus:border-[color:var(--blue)]',
              )}
            />
          </div>
          {hub ? (
            <button
              type="button"
              className="shrink-0 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              onClick={() => setIds(allSelected ? [] : members.map((m) => m.user_id))}
            >
              {allSelected ? 'Clear' : 'Select all'}
            </button>
          ) : null}
        </div>
      ) : null}

      {!hub ? (
        <div className="flex items-center justify-between px-0.5">
          <p className="text-[12px] font-medium text-[color:var(--t3)]">
            {hideActions ? 'Teammates' : `${selectedIds.length} selected`}
          </p>
          {members.length > 0 ? (
            <button
              type="button"
              className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              onClick={() => setIds(allSelected ? [] : members.map((m) => m.user_id))}
            >
              {allSelected ? 'Clear all' : 'Select all'}
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          'sn-scrollbar-none overflow-y-auto',
          hub ? 'max-h-[min(46vh,380px)]' : 'max-h-[320px] rounded-xl bg-[color:var(--s3)]/70',
        )}
      >
        {membersLoading ? (
          <div className="flex h-[180px] items-center justify-center">
            <Loader2 className="size-5 animate-spin text-[color:var(--blue)]" />
          </div>
        ) : members.length === 0 ? (
          <p className="px-4 py-10 text-center text-[13px] text-[color:var(--t2)]">
            Invite teammates first, then you can assign this scenario.
          </p>
        ) : filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-[13px] text-[color:var(--t2)]">No matches.</p>
        ) : hub ? (
          <ul className="space-y-2">
            {filtered.map((m) => {
              const selected = selectedIds.includes(m.user_id);
              const practiced = practiceByUserId?.[m.user_id]?.completed;
              const score = practiceByUserId?.[m.user_id]?.best_score;
              return (
                <li key={m.user_id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl p-3.5 text-left ring-1 transition-colors',
                      selected
                        ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] ring-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))]'
                        : 'bg-[color:var(--s3)] ring-[color:var(--line2)] hover:bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))]',
                    )}
                    aria-pressed={selected}
                    onClick={() => toggle(m.user_id)}
                  >
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border',
                        selected
                          ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                          : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
                      )}
                      aria-hidden
                    >
                      {selected ? <Check className="size-3 stroke-[2.5]" /> : null}
                    </span>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[13px] font-bold text-[color:var(--blue)] ring-2 ring-[color:var(--blue)]/20">
                      {initials(m.full_name, m.email)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-[color:var(--t1)]">
                        {m.full_name || 'Teammate'}
                      </span>
                      {m.email ? (
                        <span className="mt-0.5 block truncate text-[12px] text-[color:var(--t2)]">{m.email}</span>
                      ) : null}
                    </span>
                    {practiced ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {typeof score === 'number' ? `Practiced · ${Math.round(score)}` : 'Practiced'}
                      </span>
                    ) : practiceByUserId ? (
                      <span className="shrink-0 rounded-full bg-[color:var(--s2)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)] ring-1 ring-[color:var(--line2)]">
                        Not practiced
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="divide-y divide-[color:var(--line2)]/80">
            {filtered.map((m) => {
              const selected = selectedIds.includes(m.user_id);
              const practiced = practiceByUserId?.[m.user_id]?.completed;
              const score = practiceByUserId?.[m.user_id]?.best_score;
              return (
                <li key={m.user_id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors',
                      selected
                        ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]'
                        : 'hover:bg-[color:var(--s4)]/60',
                    )}
                    aria-pressed={selected}
                    onClick={() => toggle(m.user_id)}
                  >
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border',
                        selected
                          ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                          : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
                      )}
                      aria-hidden
                    >
                      {selected ? <Check className="size-3 stroke-[2.5]" /> : null}
                    </span>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[11px] font-semibold text-[color:var(--blue)]">
                      {initials(m.full_name, m.email)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-[color:var(--t1)]">
                        {m.full_name || 'Teammate'}
                      </span>
                      {m.email ? (
                        <span className="block truncate text-[12px] text-[color:var(--t3)]">{m.email}</span>
                      ) : null}
                    </span>
                    {practiced ? (
                      <span className="shrink-0 rounded-full bg-[color:var(--gt)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[color:var(--g)]">
                        {typeof score === 'number' ? `Practiced · ${Math.round(score)}` : 'Practiced'}
                      </span>
                    ) : practiceByUserId ? (
                      <span className="shrink-0 rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t3)]">
                        Not yet
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {hideActions ? null : (
        <div className="flex flex-wrap gap-2">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="h-10 rounded-xl px-4 text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
            >
              Cancel
            </button>
          ) : null}
          <LibraryPrimaryCtaButton
            size="lg"
            showChevron={false}
            disabled={selectedIds.length === 0 || submitting}
            onClick={() => onSubmit(selectedIds)}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : submitLabel}
          </LibraryPrimaryCtaButton>
        </div>
      )}
    </div>
  );
}
