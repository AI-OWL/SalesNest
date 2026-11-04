'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import {
  REP_CARD_SURFACE,
  RepCardFooter,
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

type Editor = 'sales' | 'target' | null;

/** Self-reported monthly sales vs target — backed by /api/rep-goals. */
export function RepMonthlyGoalCard({ className }: { className?: string }) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [editor, setEditor] = useState<Editor>(null);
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
      setEditor(null);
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

  const openEditor = (kind: Editor) => {
    if (!kind) return;
    setFormError(null);
    setDraft(String(kind === 'sales' ? Math.round(sales) : Math.round(target)));
    setEditor(kind);
  };

  const saveEditor = () => {
    const value = parseMoneyInput(draft);
    if (value == null) {
      setFormError('Enter a valid amount');
      return;
    }
    if (editor === 'sales') salesMutation.mutate(value);
    if (editor === 'target') {
      if (value <= 0) {
        setFormError('Target must be greater than zero');
        return;
      }
      targetMutation.mutate(value);
    }
  };

  return (
    <section className={cn(REP_CARD_SURFACE, className)} aria-label="Your monthly goal">
      <RepCardHeader
        variant="info"
        title="Your monthly goal"
        info="Self-reported sales for the month. Visible to you and your manager."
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

      <div className="flex flex-1 flex-col gap-4 px-5 pb-5 sm:px-6">
        {goalQuery.isPending ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-8 w-2/3 sn-sk rounded-md" />
            <div className="h-3 w-full sn-sk rounded-full" />
            <div className="h-12 w-full sn-sk rounded-xl" />
          </div>
        ) : goalQuery.isError ? (
          <p className="text-sn-sm text-[color:var(--t2)]">
            Could not load your monthly goal. Try refreshing the page.
          </p>
        ) : (
          <>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                Sales revenue
              </p>
              <p className="mt-1 text-[1.45rem] font-bold tracking-tight tabular-nums text-[color:var(--t1)] sm:text-[1.6rem]">
                {formatMoney(sales)}{' '}
                <span className="text-[1rem] font-semibold text-[color:var(--t2)] sm:text-[1.05rem]">
                  of {formatMoney(target)} target
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <RepProgressBar value={pct} />
              </div>
              <span className="shrink-0 text-sn-xs font-bold tabular-nums text-[color:var(--blue)]">
                {pct}% achieved
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-[color:var(--line2)] pt-3">
              <div>
                <p className="text-[1.05rem] font-bold tabular-nums text-[color:var(--t1)]">
                  {formatMoney(remaining)}
                </p>
                <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">Remaining to target</p>
              </div>
              <div className="border-l border-[color:var(--line2)] pl-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[1.05rem] font-bold tabular-nums text-[color:var(--t1)]">
                      {formatMoney(target)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">Monthly target</p>
                  </div>
                  {editor !== 'target' ? (
                    <button
                      type="button"
                      onClick={() => openEditor('target')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-bold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]"
                    >
                      <Pencil className="size-3" aria-hidden />
                      Edit target
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {editor ? (
              <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3.5 shadow-sm">
                <p className="text-sn-sm font-bold text-[color:var(--t1)]">
                  {editor === 'sales' ? 'Total sales this month' : 'Monthly target'}
                </p>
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
                    aria-label={editor === 'sales' ? 'Total sales this month' : 'Monthly target'}
                    autoFocus
                  />
                </div>
                {formError ? <p className="mt-2 text-sn-xs text-rose-600 dark:text-rose-400">{formError}</p> : null}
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
                    onClick={saveEditor}
                    disabled={saving}
                    className="rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-sn-sm font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openEditor('sales')}
                className="w-fit rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-bold text-white transition-colors hover:bg-[color:var(--blue-h)]"
              >
                Update sales
              </button>
            )}
          </>
        )}
      </div>

      <RepCardFooter>
        <p className="text-sn-xs text-[color:var(--t2)]">
          Rep reported · {relativeUpdated(goal?.updatedAt ?? null)}
          <span className="text-[color:var(--t3)]"> · Visible to you and your manager</span>
        </p>
      </RepCardFooter>
    </section>
  );
}
