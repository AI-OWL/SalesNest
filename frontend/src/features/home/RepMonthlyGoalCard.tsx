'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import {
  REP_CARD_SURFACE,
  RepCardHeader,
  RepProgressBar,
} from '@/features/home/RepOverviewCardShell';
import {
  fetchMyMonthlyGoal,
  parseRepMonthlyGoal,
  updateMyMonthlySales,
  updateMyMonthlyTarget,
} from '@/features/home/repGoalsApi';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  REP_HOME_PRIMARY_BTN,
  REP_OVERVIEW_CAPTION,
  REP_OVERVIEW_FIELD_EYEBROW,
  REP_OVERVIEW_GOAL_EDIT_LINK,
  REP_OVERVIEW_GOAL_PCT,
  REP_OVERVIEW_GOAL_REVENUE,
  REP_OVERVIEW_GOAL_SUBMETRIC,
  REP_OVERVIEW_GOAL_SUBMETRIC_LABEL,
  REP_OVERVIEW_GOAL_TARGET_SUFFIX,
  REP_OVERVIEW_HELPER,
} from '@/features/home/repHomePageChrome';

function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function formatMoney(n: number): string {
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
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

function relativeUpdated(iso: string | null): string {
  if (!iso) return 'Not updated yet';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Updated';
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'Updated today';
  if (days === 1) return 'Updated yesterday';
  if (days < 7) return `Updated ${days} days ago`;
  return `Updated ${new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

type Editor = 'target' | null;

/** Self-reported monthly sales vs target — backed by /api/rep-goals. */
export function RepMonthlyGoalCard({ className }: { className?: string }) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [editor, setEditor] = useState<Editor>(null);
  const [salesPopoverOpen, setSalesPopoverOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const queryKey = ['rep-monthly-goal', userId, year, month] as const;

  const goalQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await fetchMyMonthlyGoal(year, month);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load monthly goal');
      return parseRepMonthlyGoal(res.data);
    },
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const salesMutation = useMutation({
    mutationFn: async (sales: number) => {
      const res = await updateMyMonthlySales(year, month, sales);
      if (res.error || !res.data) throw new Error(res.error || 'Could not save sales');
      return parseRepMonthlyGoal(res.data);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setSalesPopoverOpen(false);
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message || 'Could not save sales'),
  });

  const targetMutation = useMutation({
    mutationFn: async (target: number) => {
      const res = await updateMyMonthlyTarget(year, month, target);
      if (res.error || !res.data) throw new Error(res.error || 'Could not save target');
      return parseRepMonthlyGoal(res.data);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setEditor(null);
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message || 'Could not save target'),
  });

  const goal = goalQuery.data;
  const sales = goal?.sales ?? 0;
  const target = goal?.target ?? 0;
  const pct = target > 0 ? Math.min(100, Math.round((sales / target) * 100)) : 0;
  const remaining = Math.max(0, target - sales);
  const saving = salesMutation.isPending || targetMutation.isPending;

  const monthOptions = useMemo(() => {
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
  }, [now]);

  const openSalesPopover = () => {
    setFormError(null);
    const n = Math.round(sales);
    setDraft(n > 0 ? n.toLocaleString() : '');
  };

  const openTargetEditor = () => {
    setFormError(null);
    setDraft(String(Math.round(target)));
    setEditor('target');
  };

  const saveSales = () => {
    const value = parseMoneyInput(draft);
    if (value == null) {
      setFormError('Enter a valid amount');
      return;
    }
    salesMutation.mutate(value);
  };

  const saveTarget = () => {
    const value = parseMoneyInput(draft);
    if (value == null) {
      setFormError('Enter a valid amount');
      return;
    }
    if (value <= 0) {
      setFormError('Target must be greater than zero');
      return;
    }
    targetMutation.mutate(value);
  };

  return (
    <section className={cn(REP_CARD_SURFACE, className)} aria-label="Your monthly goal">
      <RepCardHeader
        variant="minimal"
        dense
        title="Your monthly goal"
        action={
          <select
            id="rep-goal-month"
            aria-label="Month"
            value={`${year}-${month}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map(Number);
              if (y && m) {
                setYear(y);
                setMonth(m);
                setEditor(null);
                setSalesPopoverOpen(false);
              }
            }}
            className={cn(
              'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1.5',
              'text-sn-sm font-medium text-[color:var(--t1)]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
            )}
          >
            {monthOptions.map((opt) => (
              <option key={`${opt.year}-${opt.month}`} value={`${opt.year}-${opt.month}`}>
                {opt.label}
              </option>
            ))}
          </select>
        }
      />

      <div className="flex flex-1 flex-col gap-3 px-5 pb-4 sm:px-6">
        {goalQuery.isPending ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-8 w-2/3 sn-sk rounded-md" />
            <div className="h-3.5 w-full sn-sk rounded-full" />
            <div className="h-12 w-full sn-sk rounded-xl" />
          </div>
        ) : goalQuery.isError ? (
          <p className="text-sn-sm text-[color:var(--t2)]">
            Could not load your monthly goal. Try refreshing the page.
          </p>
        ) : (
          <>
            <div>
              <p className={REP_OVERVIEW_FIELD_EYEBROW}>Sales revenue</p>
              <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
                <span className={REP_OVERVIEW_GOAL_REVENUE}>{formatMoney(sales)}</span>
                <span className={REP_OVERVIEW_GOAL_TARGET_SUFFIX}>of {formatMoney(target)} target</span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <RepProgressBar value={pct} />
              </div>
              <span className={cn('shrink-0', REP_OVERVIEW_GOAL_PCT)}>{pct}% achieved</span>
            </div>

            <div className="grid grid-cols-2 gap-0 border-t border-[color:var(--line2)] pt-3">
              <div className="pr-4">
                <p className={REP_OVERVIEW_GOAL_SUBMETRIC}>{formatMoney(remaining)}</p>
                <p className={cn('mt-1', REP_OVERVIEW_GOAL_SUBMETRIC_LABEL)}>Remaining to target</p>
              </div>
              <div className="border-l border-[color:var(--line2)] pl-4">
                <p className={REP_OVERVIEW_GOAL_SUBMETRIC}>
                  {formatMoney(target)}
                  {editor !== 'target' ? (
                    <button
                      type="button"
                      onClick={openTargetEditor}
                      className={cn('ml-2', REP_OVERVIEW_GOAL_EDIT_LINK)}
                    >
                      <Pencil className="size-3.5" aria-hidden />
                      Edit target
                    </button>
                  ) : null}
                </p>
                <p className={cn('mt-1', REP_OVERVIEW_GOAL_SUBMETRIC_LABEL)}>Monthly target</p>
              </div>
            </div>

            {editor === 'target' ? (
              <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3.5 shadow-sm">
                <p className="text-sn-sm font-bold text-[color:var(--t1)]">Monthly target</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-sn-sm text-[color:var(--t2)]">$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className={cn(
                      'min-w-0 flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2',
                      'text-sn-sm tabular-nums text-[color:var(--t1)]',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
                    )}
                    aria-label="Monthly target"
                    autoFocus
                  />
                </div>
                {formError ? <p className="mt-2 text-sn-xs text-[color:var(--r)]">{formError}</p> : null}
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditor(null);
                      setFormError(null);
                    }}
                    className="rounded-lg px-3 py-1.5 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveTarget}
                    disabled={saving}
                    className="rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-sn-sm font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-5 border-t border-[color:var(--line2)] pt-3 sm:gap-6">
              <Popover
                open={salesPopoverOpen}
                onOpenChange={(open) => {
                  setSalesPopoverOpen(open);
                  if (open) openSalesPopover();
                  else setFormError(null);
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      REP_HOME_PRIMARY_BTN,
                      'h-9 shrink-0 px-5 text-sn-sm font-bold text-white hover:text-white',
                    )}
                  >
                    Update sales
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  side="bottom"
                  sideOffset={10}
                  showArrow
                  className={cn(
                    'w-[min(100vw-2rem,18.5rem)] gap-0 rounded-xl border border-[color:var(--line2)]',
                    'bg-[color:var(--s2)] p-4 shadow-[0_8px_28px_rgba(15,23,42,0.12)]',
                  )}
                >
                  <p className="text-base font-bold text-[color:var(--t1)]">Update sales</p>
                  <label
                    htmlFor="rep-monthly-sales-input"
                    className="mt-3 block text-sn-xs font-bold text-[color:var(--t1)]"
                  >
                    Total sales this month
                  </label>
                  <div className="relative mt-1.5">
                    <span
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sn-sm font-medium text-[color:var(--t2)]"
                      aria-hidden
                    >
                      $
                    </span>
                    <input
                      id="rep-monthly-sales-input"
                      type="text"
                      inputMode="decimal"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className={cn(
                        'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] py-2.5 pl-7 pr-3',
                        'text-sn-sm tabular-nums text-[color:var(--t1)]',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
                      )}
                      aria-describedby="rep-monthly-sales-hint"
                    />
                  </div>
                  <p id="rep-monthly-sales-hint" className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">
                    Enter your current monthly total.
                  </p>
                  {formError && salesPopoverOpen ? (
                    <p className="mt-2 text-sn-xs text-[color:var(--r)]">{formError}</p>
                  ) : null}
                  <div className="mt-4 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSalesPopoverOpen(false);
                        setFormError(null);
                      }}
                      className={cn(
                        'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-1.5',
                        'text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
                      )}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveSales}
                      disabled={saving}
                      className={cn(
                        REP_HOME_PRIMARY_BTN,
                        'h-8 px-4 text-sn-xs font-bold text-white hover:text-white',
                      )}
                    >
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </PopoverContent>
              </Popover>

              <div className="min-w-0 space-y-0.5">
                <p className={REP_OVERVIEW_HELPER}>
                  Rep reported · {relativeUpdated(goal?.updatedAt ?? null)}
                </p>
                <p className={REP_OVERVIEW_CAPTION}>Visible to you and your manager</p>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
