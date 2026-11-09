'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Info,
  Search,
  Target,
  Users,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens';
import {
  fetchTeamMonthlyGoals,
  parseTeamMonthlyGoal,
  saveTeamMonthlyTargets,
} from '@/features/home/adminTeamGoalsApi';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

type EditPolicy = 'admins' | 'admins_and_reps';

function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function monthShort(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long' });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

function money(n: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

function parseMoneyInput(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function formatInputValue(n: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Math.round(n));
}

const filterTriggerClass = cn(
  APP_FILTER_SELECT_TRIGGER,
  'w-full pl-9 text-left font-semibold',
  '[&_[data-slot=select-value]]:line-clamp-1 [&_[data-slot=select-value]]:min-w-0',
);

function FilterField({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: typeof CalendarDays;
  children: ReactNode;
}) {
  return (
    <div className="block min-w-0 space-y-1.5">
      <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[color:var(--t3)]">
        {label}
      </span>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
          aria-hidden
        />
        {children}
      </div>
    </div>
  );
}

export function AdminManageTargetsDrawer({
  open,
  onOpenChange,
  year: initialYear,
  month: initialMonth,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: number;
  month: number;
}) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [editPolicy, setEditPolicy] = useState<EditPolicy>('admins');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setYear(initialYear);
    setMonth(initialMonth);
    setQuery('');
    setFormError(null);
  }, [open, initialYear, initialMonth]);

  const goalsQuery = useQuery({
    queryKey: ['admin-team-goals', userId, year, month],
    queryFn: async () => {
      const res = await fetchTeamMonthlyGoals(year, month);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load targets');
      return parseTeamMonthlyGoal(res.data);
    },
    enabled: open && Boolean(userId),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (!goalsQuery.data) return;
    const nextDrafts: Record<string, string> = {};
    const nextBaseline: Record<string, number> = {};
    for (const row of goalsQuery.data.rows) {
      nextDrafts[row.userId] = formatInputValue(row.target || 100_000);
      nextBaseline[row.userId] = Math.round(row.target || 100_000);
    }
    setDrafts(nextDrafts);
    setBaseline(nextBaseline);
  }, [goalsQuery.data]);

  const monthOptions = useMemo(() => {
    const now = new Date();
    const opts: { year: number; month: number; label: string }[] = [];
    for (let i = 0; i < 6; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      opts.push({
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        label: monthLabel(d.getFullYear(), d.getMonth() + 1),
      });
    }
    return opts;
  }, []);

  const rows = useMemo(() => {
    const list = goalsQuery.data?.rows ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => {
      const name = (r.fullName || r.email || '').toLowerCase();
      return name.includes(q);
    });
  }, [goalsQuery.data?.rows, query]);

  const combinedTarget = useMemo(() => {
    const ids = (goalsQuery.data?.rows ?? []).map((r) => r.userId);
    return ids.reduce((sum, id) => {
      const parsed = parseMoneyInput(drafts[id] ?? '');
      return sum + (parsed ?? baseline[id] ?? 0);
    }, 0);
  }, [goalsQuery.data?.rows, drafts, baseline]);

  const dirtyCount = useMemo(() => {
    let n = 0;
    for (const [id, raw] of Object.entries(drafts)) {
      const parsed = parseMoneyInput(raw);
      if (parsed == null) continue;
      if (parsed !== baseline[id]) n += 1;
    }
    return n;
  }, [drafts, baseline]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const targets: { user_id: string; target_amount: number }[] = [];
      for (const row of goalsQuery.data?.rows ?? []) {
        const parsed = parseMoneyInput(drafts[row.userId] ?? '');
        if (parsed == null) {
          throw new Error(`Enter a valid target for ${row.fullName || row.email || 'rep'}`);
        }
        targets.push({ user_id: row.userId, target_amount: parsed });
      }
      if (!targets.length) throw new Error('No reps to update');
      const res = await saveTeamMonthlyTargets(year, month, targets);
      if (res.error || !res.data) throw new Error(res.error || 'Could not save targets');
      return parseTeamMonthlyGoal(res.data);
    },
    onSuccess: (data) => {
      setFormError(null);
      queryClient.setQueryData(['admin-team-goals', userId, year, month], data);
      void queryClient.invalidateQueries({ queryKey: ['admin-team-goals'] });
      onOpenChange(false);
    },
    onError: (err: Error) => setFormError(err.message || 'Could not save targets'),
  });

  const applyToAll = () => {
    const firstId = rows[0]?.userId ?? Object.keys(drafts)[0];
    if (!firstId) return;
    const value = drafts[firstId] ?? formatInputValue(100_000);
    const next: Record<string, string> = { ...drafts };
    for (const row of goalsQuery.data?.rows ?? []) {
      next[row.userId] = value;
    }
    setDrafts(next);
  };

  const close = () => {
    if (saveMutation.isPending) return;
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? close() : onOpenChange(next))}>
      <DialogContent
        placement="right"
        showCloseButton
        className="w-[min(100vw,38rem)] bg-[color:var(--s1)]"
        overlayClassName="bg-black/40 backdrop-blur-[2px]"
      >
        <div className="flex min-h-full flex-col">
          <div className="border-b border-[color:var(--line2)] px-5 pb-5 pt-6 pr-14 sm:px-6">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-[1.35rem] font-bold tracking-tight text-[color:var(--t1)]">
                Manage targets
              </DialogTitle>
              <DialogDescription className="text-sn-sm text-[color:var(--t2)]">
                Set monthly revenue targets for your team.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FilterField label="Month" icon={CalendarDays}>
                <Select
                  value={`${year}-${month}`}
                  onValueChange={(value) => {
                    const [y, m] = value.split('-').map(Number);
                    if (y && m) {
                      setYear(y);
                      setMonth(m);
                    }
                  }}
                >
                  <SelectTrigger className={filterTriggerClass} aria-label="Month">
                    <SelectValue placeholder="Select month" />
                  </SelectTrigger>
                  <SelectContent className={APP_FILTER_SELECT_CONTENT} position="popper">
                    {monthOptions.map((opt) => (
                      <SelectItem
                        key={`${opt.year}-${opt.month}`}
                        value={`${opt.year}-${opt.month}`}
                        className={APP_FILTER_SELECT_ITEM}
                      >
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
              <FilterField label="Team" icon={Users}>
                <Select value="sales">
                  <SelectTrigger className={filterTriggerClass} aria-label="Team">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={APP_FILTER_SELECT_CONTENT} position="popper">
                    <SelectItem value="sales" className={APP_FILTER_SELECT_ITEM}>
                      Sales team
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FilterField>
              <div className="min-w-0 sm:col-span-2">
                <FilterField label="Goal metric" icon={Target}>
                  <Select value="revenue">
                    <SelectTrigger className={filterTriggerClass} aria-label="Goal metric">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={APP_FILTER_SELECT_CONTENT} position="popper">
                      <SelectItem value="revenue" className={APP_FILTER_SELECT_ITEM}>
                        Sales revenue ($)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </FilterField>
              </div>
            </div>

            <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] px-4 py-3.5">
              <p className="text-sn-sm font-bold text-[color:var(--t1)]">
                Combined team target:{' '}
                <span className="tabular-nums text-[color:var(--blue)]">{money(combinedTarget)}</span>
              </p>
              <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
                Sum of {goalsQuery.data?.repsTotal ?? 0} individual target
                {(goalsQuery.data?.repsTotal ?? 0) === 1 ? '' : 's'}.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                  aria-hidden
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a rep"
                  className="h-9 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] pl-8 pr-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
                />
              </div>
              <button
                type="button"
                onClick={applyToAll}
                className="shrink-0 text-sn-sm font-bold text-[color:var(--blue)] transition-opacity hover:opacity-80"
              >
                Apply one target to all
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-[color:var(--line2)]">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/60 text-[11px] font-bold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    <th className="px-3 py-2.5">Rep</th>
                    <th className="px-3 py-2.5 text-right">Monthly target</th>
                  </tr>
                </thead>
                <tbody>
                  {goalsQuery.isPending ? (
                    <tr>
                      <td colSpan={2} className="px-3 py-6">
                        <div className="h-10 sn-sk rounded-lg" aria-busy />
                      </td>
                    </tr>
                  ) : goalsQuery.isError ? (
                    <tr>
                      <td colSpan={2} className="px-3 py-6 text-center text-sn-sm text-[color:var(--t2)]">
                        Could not load team targets.
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="px-3 py-6 text-center text-sn-sm text-[color:var(--t2)]">
                        No reps found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => {
                      const name = row.fullName?.trim() || row.email || 'Rep';
                      return (
                        <tr
                          key={row.userId}
                          className="border-b border-[color:var(--line2)]/70 last:border-0"
                        >
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className="flex size-8 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold text-[color:var(--t1)]">
                                {initials(name)}
                              </span>
                              <span className="truncate text-sn-sm font-bold text-[color:var(--t1)]">
                                {name}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <label className="ml-auto flex max-w-[10.5rem] items-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-[color:var(--blue)]/35">
                              <span className="text-sn-sm font-semibold text-[color:var(--t3)]">$</span>
                              <input
                                inputMode="numeric"
                                value={drafts[row.userId] ?? ''}
                                onChange={(e) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [row.userId]: e.target.value,
                                  }))
                                }
                                className="min-w-0 flex-1 bg-transparent text-right text-sn-sm font-bold tabular-nums text-[color:var(--t1)] outline-none"
                                aria-label={`Monthly target for ${name}`}
                              />
                            </label>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <fieldset className="space-y-2.5">
              <legend className="text-sn-sm font-bold text-[color:var(--t1)]">Who can edit targets?</legend>
              <label className="flex cursor-pointer items-center gap-2.5 text-sn-sm text-[color:var(--t1)]">
                <input
                  type="radio"
                  name="target-edit-policy"
                  checked={editPolicy === 'admins'}
                  onChange={() => setEditPolicy('admins')}
                  className="size-4 accent-[color:var(--blue)]"
                />
                Admins only
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sn-sm text-[color:var(--t1)]">
                <input
                  type="radio"
                  name="target-edit-policy"
                  checked={editPolicy === 'admins_and_reps'}
                  onChange={() => setEditPolicy('admins_and_reps')}
                  className="size-4 accent-[color:var(--blue)]"
                />
                Admins and reps
              </label>
              <p className="text-[11px] leading-snug text-[color:var(--t3)]">
                Preference for this session. Target amounts always save for {monthShort(year, month)}{' '}
                only.
              </p>
            </fieldset>

            <p className="flex items-start gap-1.5 text-sn-xs leading-snug text-[color:var(--t3)]">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Changes apply to {monthShort(year, month)} only. Previous months stay unchanged.
            </p>

            {formError ? (
              <p className="text-sn-sm font-medium text-[color:var(--r)]" role="alert">
                {formError}
              </p>
            ) : null}
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 sm:px-6">
            <p className="text-sn-xs text-[color:var(--t2)]">
              {dirtyCount === 0
                ? 'No changes saved yet'
                : `${dirtyCount} change${dirtyCount === 1 ? '' : 's'} ready to save`}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={close}
                disabled={saveMutation.isPending}
                className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2 text-sn-sm font-bold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  saveMutation.mutate();
                }}
                disabled={saveMutation.isPending || (goalsQuery.data?.rows.length ?? 0) === 0}
                className="rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-60"
              >
                {saveMutation.isPending ? 'Saving…' : 'Save targets'}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
