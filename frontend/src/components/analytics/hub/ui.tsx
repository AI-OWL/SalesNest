'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { UseQueryResult } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, Loader2, type LucideIcon } from 'lucide-react';
import {
  CARD_HEAD,
  CardTitle,
  DIVIDER,
  EDGE,
  FOCUS_RING,
  InlineError,
  PRIMARY_BTN,
  QUIET_BTN,
  TEXT_LINK,
  noHyphens,
} from '@/components/overview/huddleUi';
import { Skeleton } from '@/components/ui/skeleton';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import { GREEN, INK, MUTED, NEUTRAL, Pill, ScorePill, SURFACE, TD, TH, WELL } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useCrmSync } from './api';
import type { ViewState } from './state';
import type { AnalyticsFilters, FilterOptionsOut, Sampled, Tab } from './types';

export { OverviewKpiInfoTip as InfoTooltip };

// --- shared page context ---

type Hub = {
  view: ViewState;
  options: FilterOptionsOut | undefined;
  update: (next: Partial<ViewState>) => void;
  setFilters: (next: Partial<AnalyticsFilters>) => void;
  toast: (message: string, type?: 'success' | 'error') => void;
};
export const HubContext = createContext<Hub | null>(null);
export function useHub() {
  const hub = useContext(HubContext);
  if (!hub) throw new Error('useHub needs HubContext');
  return hub;
}

// --- formatting ---

const one = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
export const fmt = (n: number) => one.format(n);
export const fmtScore = (n: number) => String(Math.round(n));
export const fmtPct = (n: number) => `${Math.round(n)}%`;
export const fmtMoney = (n: number) => money.format(n);
export const plural = (n: number, word: string, many = `${word}s`) => `${fmt(n)} ${n === 1 ? word : many}`;
export const clean = (s: string | null | undefined) => (s === 'Trade-In Pushback' ? s : noHyphens(s));

export function fmtDay(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
export const fmtBucket = (iso: string, g: 'day' | 'week') => (g === 'week' ? `Week of ${fmtDay(iso)}` : fmtDay(iso));

/** Course titles are sometimes stored as slugs. */
export function title(s: string) {
  if (!/^[a-z0-9_]+$/.test(s) || !s.includes('_')) return clean(s);
  const t = s.replace(/_+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// --- layout ---

export function Card({
  title: heading,
  info,
  actions,
  badge,
  className,
  children,
}: {
  title: string;
  info: string;
  actions?: ReactNode;
  badge?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(SURFACE, className)} aria-label={heading}>
      <div className={CARD_HEAD}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <CardTitle title={heading} info={info} />
          {badge}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function LowSample({ of, noun = 'record' }: { of: Sampled; noun?: string }) {
  if (!of.low_confidence || of.sample_size === 0) return null;
  return (
    <span title={`Based on ${plural(of.sample_size, noun)}. Treat this as an early signal.`}>
      <Pill tone={OVERVIEW_PILL.amber}>Low sample</Pill>
    </span>
  );
}

export function Delta({ value, unit = '', lowerIsBetter, neutral }: { value: number | null; unit?: string; lowerIsBetter?: boolean; neutral?: boolean }) {
  if (value == null) return null;
  if (value === 0) return <Pill>No change</Pill>;
  const up = value > 0;
  const good = lowerIsBetter ? !up : up;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <Pill tone={neutral ? NEUTRAL : good ? GREEN : OVERVIEW_PILL.red} className="tabular-nums">
      <Icon className="size-3" aria-hidden />
      <span className="sr-only">{up ? 'Up' : 'Down'}</span>
      {unit === '$' ? fmtMoney(Math.abs(value)) : `${fmt(Math.abs(value))}${unit}`}
    </Pill>
  );
}

export function Missing({ children }: { children: ReactNode }) {
  return <span className={cn('text-[12px]', MUTED)}>{children}</span>;
}

// --- empty states ---

export const OPEN_CUSTOM_RANGE = 'analytics:custom-range';

type Action = 'crm' | 'calls' | 'practice' | 'courses' | 'team' | 'range' | 'source' | { tab: Tab; label: string };

const LINKS: Record<'calls' | 'practice' | 'courses' | 'team' | 'crm', { staff: [string, string]; rep?: [string, string] }> = {
  crm: { staff: ['Connect CRM', '/settings/integrations'] },
  calls: { staff: ['Connect call capture', '/settings/integrations?tab=call-capture'], rep: ['Open my calls', '/home/call-insights'] },
  practice: { staff: ['Assign a roleplay', '/training'], rep: ['Start a roleplay', '/training'] },
  courses: { staff: ['Open courses', '/library'], rep: ['Open my courses', '/home/programs'] },
  team: { staff: ['Invite reps', '/team'] },
};

export function Cta({ action, compact }: { action: Action; compact?: boolean }) {
  const { view, options, update, setFilters, toast } = useHub();
  const sync = useCrmSync(view.filters.rooftop_id, (m) => toast(m), (m) => toast(m, 'error'));
  const cls = compact ? TEXT_LINK : PRIMARY_BTN;
  const quiet = compact ? TEXT_LINK : QUIET_BTN;
  const f = view.filters;

  if (typeof action === 'object') {
    return (
      <button type="button" className={cls} onClick={() => update({ tab: action.tab, rep: null })}>
        {action.label}
      </button>
    );
  }
  if (action === 'source') {
    return (
      <button type="button" className={cls} onClick={() => setFilters({ source: 'all' })}>
        Show all sources
      </button>
    );
  }
  if (action === 'crm' && options?.can_sync_crm) {
    return (
      <button type="button" className={cn(cls, 'disabled:opacity-60')} disabled={sync.isPending} onClick={() => sync.mutate()}>
        {sync.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
        {sync.isPending ? 'Syncing deals' : 'Sync CRM deals'}
      </button>
    );
  }
  const link = action === 'range' ? undefined : LINKS[action][options?.viewer === 'rep' ? 'rep' : 'staff'];
  if (link) {
    return (
      <Link href={link[1]} className={cls}>
        {link[0]}
      </Link>
    );
  }
  if (f.date_range !== '90d') {
    return (
      <button type="button" className={quiet} onClick={() => setFilters({ date_range: '90d', start_date: null, end_date: null })}>
        View last 90 days
      </button>
    );
  }
  if (f.role || f.rooftop_id || f.source !== 'all') {
    return (
      <button type="button" className={quiet} onClick={() => setFilters({ role: null, rooftop_id: null, source: 'all' })}>
        Clear filters
      </button>
    );
  }
  return (
    <button type="button" className={quiet} onClick={() => window.dispatchEvent(new Event(OPEN_CUSTOM_RANGE))}>
      Pick custom dates
    </button>
  );
}

export function Empty({ icon: Icon, title: heading, text, action }: { icon: LucideIcon; title: string; text: string; action: Action }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 pb-10 pt-5 text-center" role="status">
      <span className={cn('mb-3 flex size-10 items-center justify-center rounded-full', OVERVIEW_PILL.blue)}>
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <p className={cn('text-[14px] font-medium', INK)}>{heading}</p>
      <p className={cn('mb-4 mt-1 max-w-sm text-[13px] leading-relaxed', MUTED)}>{text}</p>
      <Cta action={action} />
    </div>
  );
}

// --- loading and errors ---

export function BlockSkeleton({ height = 240, kpis = 0 }: { height?: number; kpis?: number }) {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading analytics">
      {kpis ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: kpis }, (_, i) => (
            <div key={i} className={cn(SURFACE, 'gap-3 p-5')}>
              <Skeleton className="h-4 w-28 rounded" />
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
          ))}
        </div>
      ) : null}
      <div className={cn(SURFACE, 'gap-4 p-5')}>
        <Skeleton className="h-5 w-44 rounded" />
        <Skeleton className="w-full rounded-lg" style={{ height }} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className={cn(SURFACE, 'gap-4 p-5')}>
            <Skeleton className="h-5 w-36 rounded" />
            <Skeleton className="h-52 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Loaded<T>({ query, skeleton, children }: { query: UseQueryResult<T>; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  const { toast, view, setFilters } = useHub();
  const failed = query.isError ? query.error.message : null;
  const hasData = query.data !== undefined;
  useEffect(() => {
    if (failed) toast(hasData ? "Couldn't refresh analytics" : "Couldn't load analytics", 'error');
  }, [failed, hasData, toast]);

  const retry = () => void query.refetch();
  if (query.data !== undefined) {
    return (
      <div className="flex flex-col gap-4">
        {failed ? <InlineError message={`Showing earlier results. ${failed}`} onRetry={retry} /> : null}
        {children(query.data)}
      </div>
    );
  }
  if (failed) {
    const filtered = view.filters.role || view.filters.rooftop_id;
    return (
      <div className={cn(SURFACE, 'items-center px-5 py-12 text-center')} role="alert">
        <span className={cn('mb-3 flex size-10 items-center justify-center rounded-full', OVERVIEW_PILL.red)}>
          <AlertCircle className="size-[18px]" aria-hidden />
        </span>
        <p className={cn('text-[14px] font-medium', INK)}>Couldn&apos;t load this view</p>
        <p className={cn('mb-4 mt-1 max-w-sm text-[13px]', MUTED)}>{failed}</p>
        <div className="flex gap-2">
          <button type="button" className={PRIMARY_BTN} onClick={retry} disabled={query.isFetching}>
            {query.isFetching ? 'Retrying' : 'Try again'}
          </button>
          {filtered ? (
            <button type="button" className={QUIET_BTN} onClick={() => setFilters({ role: null, rooftop_id: null })}>
              Clear filters
            </button>
          ) : null}
        </div>
      </div>
    );
  }
  return <>{skeleton ?? <BlockSkeleton />}</>;
}

// --- charts ---

export const COLOR = {
  practice: 'var(--blue)',
  calls: 'var(--pu)',
  money: 'var(--g)',
  warn: 'var(--a)',
  bad: 'var(--r)',
  muted: 'var(--t3)',
};
export const PALETTE = [COLOR.practice, COLOR.calls, COLOR.money, COLOR.warn, COLOR.bad, COLOR.muted];
export const GRID = { stroke: 'var(--line2)', vertical: false } as const;
export const AXIS = { tick: { fill: 'var(--t2)', fontSize: 11 }, tickLine: false, axisLine: false } as const;
export const CURSOR = { fill: 'var(--s3)' };

export function useMotion() {
  const reduce = useReducedMotion() === true;
  return { isAnimationActive: !reduce, animationDuration: 600, animationEasing: 'ease-out' as const };
}

export type Series = { key: string; label: string; color: string; dashed?: boolean };

export function useSeries() {
  const [hidden, setHidden] = useState<string[]>([]);
  return {
    hidden,
    off: (key: string) => hidden.includes(key),
    toggle: (key: string) => setHidden((h) => (h.includes(key) ? h.filter((k) => k !== key) : [...h, key])),
  };
}

export function SeriesLegend({ series, state }: { series: Series[]; state: ReturnType<typeof useSeries> }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Toggle chart series">
      {series.map((s) => {
        const off = state.off(s.key);
        return (
          <button
            key={s.key}
            type="button"
            aria-pressed={!off}
            onClick={() => state.toggle(s.key)}
            className={cn('inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] transition-colors hover:bg-[color:var(--s3)]', FOCUS_RING, off ? cn(MUTED, 'line-through opacity-60') : INK)}
          >
            <span aria-hidden className="h-2 w-2.5 rounded-sm" style={s.dashed ? { height: 0, borderTop: `2px dashed ${s.color}` } : { background: s.color }} />
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

type TipEntry = { dataKey?: string | number; name?: string | number; value?: unknown; color?: string; payload?: Record<string, unknown> };

export function TipBox({ heading, rows, foot }: { heading: ReactNode; rows: { label: ReactNode; value: ReactNode; color?: string }[]; foot?: ReactNode }) {
  return (
    <div className={cn('min-w-[160px] max-w-[260px] rounded-lg border bg-[color:var(--s2)] px-3 py-2 text-[12px] shadow-lg', EDGE)}>
      <p className={cn('mb-1 font-medium', INK)}>{heading}</p>
      {rows.map((r, i) => (
        <p key={i} className={cn('flex items-center gap-2 py-0.5', MUTED)}>
          {r.color ? <span aria-hidden className="size-2 shrink-0 rounded-sm" style={{ background: r.color }} /> : null}
          <span className="min-w-0 flex-1">{r.label}</span>
          <span className={cn('font-medium tabular-nums', INK)}>{r.value}</span>
        </p>
      ))}
      {foot ? <p className={cn('mt-1 border-t pt-1', EDGE, MUTED)}>{foot}</p> : null}
    </div>
  );
}

export const sampleNote = (n: unknown, noun = 'session') =>
  typeof n === 'number' && n > 0 ? `${plural(n, noun)}${n < 5 ? ' · low sample' : ''}` : null;

export function ChartTip({
  active,
  payload,
  label,
  heading,
  format = fmt,
  foot,
}: {
  active?: boolean;
  payload?: TipEntry[];
  label?: string | number;
  heading?: (label: string, row: Record<string, unknown>) => ReactNode;
  format?: (v: number, key: string) => string;
  foot?: (row: Record<string, unknown>, key: string) => ReactNode;
}) {
  const rows = (payload ?? []).filter((p) => typeof p.value === 'number' && Number.isFinite(p.value));
  if (!active || !rows.length) return null;
  const row = rows[0].payload ?? {};
  return (
    <TipBox
      heading={heading ? heading(String(label ?? ''), row) : label}
      rows={rows.map((p) => ({ label: p.name, value: format(p.value as number, String(p.dataKey)), color: p.color }))}
      foot={foot?.(row, String(rows[0].dataKey))}
    />
  );
}

export function ChartBox({ height = 280, label, children }: { height?: number; label: string; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className="w-full px-2 pb-4 sm:px-3" style={{ height: height + 16 }}>
      {children}
    </div>
  );
}

// --- sortable table ---

export type Column<T> = {
  key: string;
  label: string;
  sort?: (row: T) => number | string | null;
  render: (row: T) => ReactNode;
  className?: string;
};

export function SortTable<T>({
  rows,
  columns,
  rowKey,
  initial,
  onRow,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  initial?: { key: string; desc: boolean };
  onRow?: (row: T) => void;
}) {
  const [sort, setSort] = useState(initial ?? null);
  const sorted = useMemo(() => {
    const get = columns.find((c) => c.key === sort?.key)?.sort;
    if (!get || !sort) return rows;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; // missing values stay last
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.desc ? -d : d;
    });
  }, [rows, columns, sort]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className={cn('border-y', EDGE, WELL)}>
          <tr>
            {columns.map((c) => {
              const on = sort?.key === c.key;
              const Icon = !on ? ArrowUpDown : sort?.desc ? ArrowDown : ArrowUp;
              return (
                <th key={c.key} scope="col" aria-sort={on ? (sort?.desc ? 'descending' : 'ascending') : undefined} className={cn(TH, 'whitespace-nowrap', c.className)}>
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => setSort({ key: c.key, desc: on ? !sort?.desc : c !== columns[0] })}
                      className={cn('inline-flex items-center gap-1 rounded hover:text-[color:var(--t1)]', FOCUS_RING, on && INK)}
                    >
                      {c.label}
                      <Icon className={cn('size-3', !on && 'opacity-40')} aria-hidden />
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className={DIVIDER}>
          {sorted.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRow ? () => onRow(r) : undefined}
              className={cn(INK, onRow && 'cursor-pointer transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)]')}
            >
              {columns.map((c) => (
                <td key={c.key} className={cn(TD, 'tabular-nums', c.className)}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const SELECT = cn(
  'h-8 max-w-[200px] rounded-lg border bg-[color:var(--s2)] px-2 text-[13px] text-[color:var(--t1)]',
  EDGE,
  FOCUS_RING,
);

export const score = (v: number | null, empty = 'No scores') => (v == null ? <Missing>{empty}</Missing> : <ScorePill score={Math.round(v)} />);

export function Progress({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn('h-1.5 w-16 overflow-hidden rounded-full', WELL)}>
        <span className="block h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${value}%` }} />
      </span>
      {fmtPct(value)}
    </span>
  );
}
