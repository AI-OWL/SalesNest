'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, Pencil } from 'lucide-react';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import {
  GoalProgressSlider,
  moneySliderStep,
} from '@/features/home/GoalProgressSlider';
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

const CARD_PAD = 'p-4 sm:p-5';
const OUTLINE_BTN =
  'inline-flex items-center justify-center rounded-xl border border-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-bold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]';

function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function monthShort(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long' });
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

/** Self-reported monthly sales vs target — layout mirrors admin team revenue card. */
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
  const [draftSales, setDraftSales] = useState<number | null>(null);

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
    refetchOnWindowFocus: true,
  });

  const salesMutation = useMutation({
    mutationFn: async (sales: number) => {
      const res = await updateMyMonthlySales(year, month, sales);
      if (res.error || !res.data) throw new Error(res.error || 'Could not save sales');
      return parseRepMonthlyGoal(res.data);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setDraftSales(null);
      setSalesPopoverOpen(false);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-team-goals'] });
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
      void queryClient.invalidateQueries({ queryKey: ['admin-team-goals'] });
    },
    onError: (err: Error) => setFormError(err.message || 'Could not save target'),
  });

  const goal = goalQuery.data;
  const savedSales = goal?.sales ?? 0;
  const target = goal?.target ?? 0;
  const sales = draftSales ?? savedSales;
  const pct = target > 0 ? Math.min(100, Math.round((sales / target) * 100)) : 0;
  const remaining = Math.max(0, target - sales);
  const saving = salesMutation.isPending || targetMutation.isPending;
  const hasTarget = target > 0;
  const hasSales = sales > 0;
  const sliderMax = Math.max(target, savedSales, 1);
  const sliderStep = moneySliderStep(sliderMax);

  useEffect(() => {
    setDraftSales(null);
  }, [year, month, savedSales, target]);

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
    setDraft(String(Math.round(target || 0)));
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
    <section
      aria-label="Your monthly goal"
      className={cn(
        REP_CARD_SURFACE,
        'overflow-hidden',
        hasTarget && !hasSales && 'border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))]',
        className,
      )}
    >
      <div
        className={cn(
          'flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line2)]',
          CARD_PAD,
          'pb-3',
        )}
      >
        <div className="min-w-0">
          <h2 className="text-sn-lg font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
            Your monthly goal · {monthShort(year, month)}
          </h2>
          <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
            Self-reported sales, separate from this week’s practice metrics
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={`${year}-${month}`}
            onValueChange={(v) => {
              const [yRaw, mRaw] = v.split('-');
              const nextYear = Number(yRaw);
              const nextMonth = Number(mRaw);
              if (!Number.isFinite(nextYear) || !Number.isFinite(nextMonth)) return;
              setYear(nextYear);
              setMonth(nextMonth);
              setEditor(null);
              setSalesPopoverOpen(false);
            }}
          >
            <SelectTrigger
              className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[10.5rem]')}
              aria-label="Select month"
            >
              <CalendarDays className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent align="end" className={APP_FILTER_SELECT_CONTENT}>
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
          <button type="button" onClick={openTargetEditor} className={OUTLINE_BTN}>
            <Pencil className="mr-1.5 size-3.5" aria-hidden />
            Edit target
          </button>
        </div>
      </div>

      {hasTarget && !hasSales && !goalQuery.isPending && !goalQuery.isError ? (
        <div className="flex items-start gap-2.5 border-b border-[color:color-mix(in_oklab,var(--a)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-2.5 sm:px-5">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[color:var(--a)]" aria-hidden />
          <p className="text-sn-xs leading-snug text-[color:var(--t1)]">
            <span className="font-semibold">Target is set, but no sales are logged yet.</span>{' '}
            <span className="text-[color:var(--t2)]">
              Update sales so your manager sees attainment.
            </span>
          </p>
        </div>
      ) : null}

      <div
        className={cn(
          'grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(11rem,0.9fr)] lg:items-stretch',
          CARD_PAD,
          'pt-5',
        )}
      >
        <div className="min-w-0">
          {goalQuery.isPending ? (
            <div className="space-y-3" aria-busy>
              <div className="h-9 w-2/3 sn-sk rounded-md" />
              <div className="h-3 w-40 sn-sk rounded-md" />
            </div>
          ) : goalQuery.isError ? (
            <p className="text-sn-sm text-[color:var(--t2)]">Could not load your monthly goal.</p>
          ) : !hasTarget && !hasSales ? (
            <div className="space-y-2">
              <p className="text-sn-base font-semibold text-[color:var(--t1)]">No target set for this month</p>
              <p className="max-w-md text-sn-sm leading-snug text-[color:var(--t2)]">
                Set a monthly target, then update sales as deals close.
              </p>
              <button type="button" onClick={openTargetEditor} className={cn(OUTLINE_BTN, 'mt-2')}>
                Set target
              </button>
            </div>
          ) : (
            <>
              <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span
                  className={cn(
                    'text-[clamp(2.15rem,4.2vw,2.85rem)] font-semibold tabular-nums leading-none tracking-[-0.03em]',
                    hasSales ? 'text-[color:var(--t1)]' : 'text-[color:var(--a)]',
                  )}
                >
                  {formatMoney(sales)}
                </span>
                <span className="text-sn-base font-medium tabular-nums text-[color:var(--t2)]">
                  of <span className="font-semibold text-[color:var(--t1)]">{formatMoney(target)}</span>{' '}
                  target
                </span>
              </p>

              <div className="mt-4">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sn-sm">
                  {hasSales ? (
                    <>
                      <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                        {pct}% achieved
                      </span>
                      <span className="text-[color:var(--t2)]">
                        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                          {formatMoney(remaining)}
                        </span>{' '}
                        remaining
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-medium text-[color:var(--a)]">0% reported</span>
                      <span className="text-[color:var(--t2)]">{formatMoney(target)} still open</span>
                    </>
                  )}
                </div>
                <GoalProgressSlider
                  value={sales}
                  min={0}
                  max={sliderMax}
                  step={sliderStep}
                  fillRatio={target > 0 ? Math.min(1, sales / target) : 0}
                  tone={hasSales ? 'accent' : 'caution'}
                  disabled={!hasTarget}
                  busy={salesMutation.isPending}
                  ariaLabel="Drag to update reported sales"
                  onChange={setDraftSales}
                  onCommit={(next) => {
                    setDraftSales(next);
                    if (Math.round(next) === Math.round(savedSales)) {
                      setDraftSales(null);
                      return;
                    }
                    salesMutation.mutate(next);
                  }}
                />
                <p className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">
                  Drag to update sales · releases save automatically
                </p>
              </div>

              {editor === 'target' ? (
                <div className="mt-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3.5">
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
                  {formError && editor === 'target' ? (
                    <p className="mt-2 text-sn-xs text-[color:var(--r)]">{formError}</p>
                  ) : null}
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
            </>
          )}
        </div>

        <div
          className={cn(
            'flex flex-col justify-center gap-2 rounded-[12px] border px-4 py-3.5',
            hasTarget && !hasSales
              ? 'border-[color:color-mix(in_oklab,var(--a)_24%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_7%,var(--s1))]'
              : 'border-[color:var(--line2)] bg-[color:var(--s2)]/55',
          )}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
            Sales update
          </p>
          <p className="text-sn-xs leading-snug text-[color:var(--t2)]">
            Rep reported · {relativeUpdated(goal?.updatedAt ?? null)}
          </p>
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
                className="mt-1 inline-flex h-9 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
              >
                Update sales
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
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
                />
              </div>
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
                  className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-1.5 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveSales}
                  disabled={saving}
                  className="rounded-lg bg-[color:var(--blue)] px-3.5 py-1.5 text-sn-sm font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </PopoverContent>
          </Popover>
          <p className="text-[11px] leading-snug text-[color:var(--t3)]">Visible to you and your manager</p>
        </div>
      </div>
    </section>
  );
}
