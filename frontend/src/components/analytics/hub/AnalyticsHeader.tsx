'use client';

import { useEffect, useState } from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { EDGE, FOCUS_RING, PRIMARY_BTN, QUIET_BTN } from '@/components/overview/huddleUi';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { CoachingHeader, FilterChip, INK, MUTED, Pill } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { HUB_KEY, downloadCsv, useLiveUpdates, useTabData } from './api';
import { TABS, rangeError } from './state';
import type { Source, Tab } from './types';
import { OPEN_CUSTOM_RANGE, SELECT, clean, fmtDay, plural, useHub } from './ui';

const NOUN: Record<Tab, string> = {
  'revenue-activation': 'session',
  teams: 'session',
  reps: 'session',
  'real-calls': 'call',
  courses: 'enrollment',
};

function useAgo(at: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);
  if (!at) return null;
  const mins = Math.floor(Math.max(0, now - at) / 60_000);
  return mins < 1 ? 'Updated just now' : `Updated ${mins} min ago`;
}

function CustomRange({ start, end, onClose }: { start: string; end: string; onClose: () => void }) {
  const { setFilters } = useHub();
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const error = rangeError(from, to);
  return (
    <form
      className="flex flex-wrap items-center gap-2 pb-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (error) return;
        setFilters({ date_range: 'custom', start_date: from, end_date: to });
        onClose();
      }}
    >
      <input type="date" aria-label="Start date" className={SELECT} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
      <span className={MUTED}>to</span>
      <input type="date" aria-label="End date" className={SELECT} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
      <button type="submit" className={PRIMARY_BTN} disabled={Boolean(error)}>
        Apply
      </button>
      <button type="button" className={QUIET_BTN} onClick={onClose}>
        Cancel
      </button>
      {error ? (
        <span role="alert" className={cn('text-[12px]', MUTED)}>
          {error}
        </span>
      ) : null}
    </form>
  );
}

export function AnalyticsHeader() {
  const { view, options, update, setFilters, toast } = useHub();
  const { tab, filters: f, groupBy } = view;
  const client = useQueryClient();
  // Same key as the open tab, so this shares its request.
  const query = useTabData(tab, f, groupBy, 1);
  const meta = query.data?.meta;
  const fetching = useIsFetching({ queryKey: [HUB_KEY] }) > 0;
  const live = useLiveUpdates();
  const ago = useAgo(query.dataUpdatedAt);
  const [custom, setCustom] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const open = () => setCustom(true);
    window.addEventListener(OPEN_CUSTOM_RANGE, open);
    return () => window.removeEventListener(OPEN_CUSTOM_RANGE, open);
  }, []);

  const runExport = async () => {
    setExporting(true);
    try {
      await downloadCsv(tab, f, groupBy);
      toast('CSV exported');
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't export the CSV", 'error');
    } finally {
      setExporting(false);
    }
  };

  const rooftops = options?.rooftops ?? [];
  const roles = options?.roles ?? [];
  const isRep = options?.viewer === 'rep';

  return (
    <>
      <CoachingHeader
        title="Analytics"
        info="How practice, real calls, and courses connect to results. Everything here comes from your team's recorded activity."
        meta={meta ? `${fmtDay(meta.start_date)} to ${fmtDay(meta.end_date)}` : undefined}
        actions={
          <>
            {meta ? (
              <Pill tone={meta.low_confidence && meta.sample_size > 0 ? OVERVIEW_PILL.amber : undefined} className="tabular-nums">
                {meta.sample_size ? plural(meta.sample_size, NOUN[tab]) : `No ${NOUN[tab]}s yet`}
                {meta.low_confidence && meta.sample_size > 0 ? ' · low sample' : ''}
              </Pill>
            ) : null}
            <span className={cn('inline-flex items-center gap-1.5 px-1 text-[12px]', MUTED)} title={live ? 'Live updates are on' : 'Refreshes every 30 seconds'}>
              <span aria-hidden className={cn('size-2 rounded-full', live ? 'bg-[color:var(--g)] motion-safe:animate-pulse' : 'bg-[color:var(--t3)]')} />
              {ago ?? (fetching ? 'Loading' : 'Not updated')}
            </span>
            <button type="button" className={QUIET_BTN} aria-label="Refresh" disabled={fetching} onClick={() => void client.invalidateQueries({ queryKey: [HUB_KEY] })}>
              <RefreshCw className={cn('size-3.5', fetching && 'motion-safe:animate-spin')} aria-hidden />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button type="button" className={QUIET_BTN} disabled={exporting || !meta} onClick={runExport}>
              {exporting ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
              Export CSV
            </button>
          </>
        }
      />
      <div className={cn('z-20 mb-4 border-b bg-[color:var(--bg)] pt-1 md:sticky md:top-0', EDGE)}>
        <div className="flex flex-wrap items-center gap-2 pb-3">
          <div role="group" aria-label="Date range" className="flex gap-1">
            {(['7d', '30d', '90d'] as const).map((r) => (
              <FilterChip
                key={r}
                on={f.date_range === r}
                onClick={() => {
                  setCustom(false);
                  setFilters({ date_range: r, start_date: null, end_date: null });
                }}
              >
                {r.toUpperCase()}
              </FilterChip>
            ))}
            <button
              type="button"
              aria-expanded={custom}
              aria-pressed={f.date_range === 'custom'}
              onClick={() => setCustom((c) => !c)}
              className={cn(
                'inline-flex h-8 items-center rounded-lg border px-3 text-[13px] font-medium transition-colors',
                FOCUS_RING,
                f.date_range === 'custom'
                  ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:bg-[color:var(--s3)]',
              )}
            >
              Custom
            </button>
          </div>
          {rooftops.length > 1 ? (
            <select aria-label="Rooftop" className={SELECT} value={f.rooftop_id ?? ''} onChange={(e) => setFilters({ rooftop_id: e.target.value || null, role: null })}>
              <option value="">All rooftops</option>
              {rooftops.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : rooftops[0] ? (
            <span className={cn('inline-flex h-8 items-center rounded-lg border px-3 text-[13px]', EDGE, INK)} aria-label={`Rooftop: ${rooftops[0].name}`}>
              {rooftops[0].name}
            </span>
          ) : null}
          {!isRep && (roles.length > 0 || f.role) ? (
            <select aria-label="Role" className={SELECT} value={f.role ?? ''} onChange={(e) => setFilters({ role: e.target.value || null })}>
              <option value="">All roles</option>
              {(f.role && !roles.includes(f.role) ? [f.role, ...roles] : roles).map((r) => (
                <option key={r} value={r}>
                  {clean(r)}
                </option>
              ))}
            </select>
          ) : null}
          <select aria-label="Source" className={SELECT} value={f.source} onChange={(e) => setFilters({ source: e.target.value as Source })}>
            <option value="all">All sources</option>
            <option value="practice">Practice</option>
            <option value="real_calls">Real calls</option>
          </select>
        </div>
        {custom ? <CustomRange start={f.start_date ?? meta?.start_date ?? ''} end={f.end_date ?? meta?.end_date ?? ''} onClose={() => setCustom(false)} /> : null}
        <PageSectionTabBar
          tabs={TABS}
          active={tab}
          onChange={(id) => update({ tab: id, rep: null })}
          ariaLabel="Analytics sections"
          selectedTone="blue"
          className="gap-6 overflow-x-auto whitespace-nowrap pb-px"
        />
      </div>
    </>
  );
}
