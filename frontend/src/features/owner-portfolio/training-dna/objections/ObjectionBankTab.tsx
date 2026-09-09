'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import {
  fetchObjectionCell,
  type ObjectionCategory,
  type ObjectionHeatmap,
} from '../api';
import { HEAT_META, MiniSpark, formatPct, trendArrow } from '../shared';

function CellDetailPanel({
  categoryId,
  storeId,
  onClose,
  onJumpModule,
}: {
  categoryId: string;
  storeId: string;
  onClose: () => void;
  onJumpModule?: () => void;
}) {
  const detail = useQuery({
    queryKey: ['owner-training-dna', 'cell', categoryId, storeId],
    queryFn: async () => {
      const res = await fetchObjectionCell(categoryId, storeId);
      if (res.error || !res.data) throw new Error(res.error || 'Could not load cell');
      return res.data;
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal>
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)] shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Cell detail
            </p>
            {detail.data ? (
              <h2 className="mt-0.5 text-[16px] font-semibold text-[color:var(--t1)]">
                {detail.data.objection_name} · {detail.data.store_name}
              </h2>
            ) : (
              <div className="mt-2 h-5 w-48 animate-pulse rounded bg-[color:var(--s3)]" />
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-[13px]">
            Close
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {detail.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-[6px] bg-[color:var(--s3)]" />
              ))}
            </div>
          ) : detail.error || !detail.data ? (
            <p className="text-[13px] text-[color:var(--t2)]">Could not load this cell.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                  <p className="text-[11px] text-[color:var(--t3)]">Pass rate</p>
                  <p className="text-[18px] font-semibold tabular-nums text-[color:var(--t1)]">
                    {detail.data.pass_rate == null
                      ? '—'
                      : formatPct(detail.data.pass_rate)}
                  </p>
                  <p className="text-[11px] text-[color:var(--t3)]">
                    {detail.data.attempt_volume} attempts · {detail.data.level}
                  </p>
                </div>
                <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                  <p className="text-[11px] text-[color:var(--t3)]">Cell trend (90d)</p>
                  <div className="mt-1 flex items-center gap-2">
                    <MiniSpark
                      values={detail.data.cell_trend_90d}
                      className="text-[color:var(--blue)]"
                    />
                    <span
                      className={cn(
                        'text-[12px] font-semibold',
                        trendArrow(detail.data.cell_trend_delta).className,
                      )}
                    >
                      {trendArrow(detail.data.cell_trend_delta).symbol}{' '}
                      {detail.data.cell_trend_direction}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-[6px] border border-[color:var(--line2)] px-3 py-2.5">
                <p className="text-[12px] font-semibold text-[color:var(--t1)]">
                  Objection frequency · {detail.data.frequency_trend}
                </p>
                <MiniSpark
                  values={detail.data.frequency_data_90d}
                  className="mt-2 text-[color:var(--a)]"
                />
                {detail.data.frequency_trend === 'rising' &&
                detail.data.cell_trend_direction === 'falling' ? (
                  <p className="mt-2 text-[12px] text-[color:var(--r)]">
                    Rising frequency + falling pass rate — most urgent combination.
                  </p>
                ) : null}
              </div>

              <div>
                <p className="mb-2 text-[12px] font-semibold text-[color:var(--t1)]">
                  Weak reps at this store
                </p>
                {detail.data.weak_reps.length === 0 ? (
                  <p className="text-[12px] text-[color:var(--t3)]">No weak reps flagged here.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.data.weak_reps.map((r) => (
                      <li
                        key={r.rep_id}
                        className="flex items-center justify-between rounded-[6px] border border-[color:var(--line2)] px-3 py-2 text-[12px]"
                      >
                        <span className="font-medium text-[color:var(--t1)]">{r.rep_name}</span>
                        <span className="tabular-nums text-[color:var(--t2)]">
                          {formatPct(r.pass_rate)} · {r.attempts} attempts
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {detail.data.related_module_title ? (
                <button
                  type="button"
                  onClick={onJumpModule}
                  className="text-[12px] font-semibold text-[color:var(--blue)] underline"
                >
                  Related module: {detail.data.related_module_title}
                </button>
              ) : null}

              <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Suggested action
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {detail.data.suggested_action.label}
                </p>
                {detail.data.suggested_action.route === 'coaching' ? (
                  <Link
                    href="/owner/managers"
                    className="mt-2 inline-flex rounded-[6px] bg-[color:var(--blue)] px-3 py-1.5 text-[12px] font-semibold text-white"
                  >
                    Open Coaching & Actions
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onJumpModule}
                    className="mt-2 inline-flex rounded-[6px] bg-[color:var(--blue)] px-3 py-1.5 text-[12px] font-semibold text-white"
                  >
                    Review related module
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Heatmap({
  heatmap,
  onCellClick,
}: {
  heatmap: ObjectionHeatmap;
  onCellClick: (categoryId: string, storeId: string) => void;
}) {
  const colAvg = useMemo(() => {
    const m = new Map<string, number | null | undefined>();
    for (const c of heatmap.column_summary) m.set(c.store_id, c.avg_pass_rate);
    return m;
  }, [heatmap.column_summary]);

  if (!heatmap.stores.length) {
    return (
      <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-8 text-center text-[13px] text-[color:var(--t3)]">
        Add stores to see the objection heatmap.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
      <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]">
            <th className="sticky left-0 z-10 bg-[color:var(--s2)] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Objection
            </th>
            {heatmap.stores.map((s) => (
              <th
                key={s.id}
                className="px-2 py-2.5 text-center text-[10px] font-semibold text-[color:var(--t2)]"
                title={s.name}
              >
                <span className="line-clamp-2 max-w-[72px]">{s.name}</span>
              </th>
            ))}
            <th className="px-3 py-2.5 text-center text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Portfolio
            </th>
          </tr>
        </thead>
        <tbody>
          {heatmap.rows.map((row) => {
            const trend = trendArrow(row.portfolio_trend_delta);
            return (
              <tr key={row.objection_category_id} className="border-b border-[color:var(--line2)]">
                <td className="sticky left-0 z-10 bg-[color:var(--s1)] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[color:var(--t1)]">{row.name}</span>
                    <span className={cn('text-[11px]', trend.className)} title="90d portfolio trend">
                      {trend.symbol}
                    </span>
                    <MiniSpark
                      values={row.portfolio_trend_90d}
                      className="hidden text-[color:var(--t3)] sm:inline"
                    />
                  </div>
                </td>
                {row.cells.map((cell) => {
                  const meta = HEAT_META[cell.level] ?? HEAT_META.insufficient;
                  return (
                    <td key={cell.store_id} className="p-1">
                      <button
                        type="button"
                        onClick={() =>
                          onCellClick(cell.objection_category_id, cell.store_id)
                        }
                        className={cn(
                          'flex h-11 w-full min-w-[56px] flex-col items-center justify-center rounded-[6px] transition-colors',
                          meta.bg,
                        )}
                        title={
                          cell.level === 'insufficient'
                            ? 'Not enough data'
                            : `${formatPct(cell.pass_rate ?? 0)} · ${cell.attempt_volume} attempts`
                        }
                      >
                        {cell.level === 'insufficient' ? (
                          <span className="text-[9px] text-[color:var(--t3)]">n/a</span>
                        ) : (
                          <span className={cn('text-[12px] font-semibold tabular-nums', meta.text)}>
                            {Math.round(cell.pass_rate ?? 0)}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-center">
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {formatPct(row.portfolio_avg_pass_rate)}
                  </span>
                </td>
              </tr>
            );
          })}
          <tr className="bg-[color:var(--s2)]">
            <td className="sticky left-0 z-10 bg-[color:var(--s2)] px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Store avg
            </td>
            {heatmap.stores.map((s) => {
              const avg = colAvg.get(s.id);
              return (
                <td key={s.id} className="px-2 py-2.5 text-center text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                  {avg == null ? '—' : formatPct(avg)}
                </td>
              );
            })}
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function ListView({ categories }: { categories: ObjectionCategory[] }) {
  return (
    <div className="space-y-2">
      {categories.map((c) => {
        const trend = trendArrow(c.portfolio_trend_delta);
        return (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3"
          >
            <div>
              <p className="text-[14px] font-semibold text-[color:var(--t1)]">{c.name}</p>
              <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                {c.weak_store_count} stores weak · frequency {c.frequency_trend}
                {c.is_new ? ' · new category' : ''}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <MiniSpark values={c.portfolio_trend_90d} className="text-[color:var(--blue)]" />
              <span className={cn('text-[12px] font-semibold', trend.className)}>
                {trend.symbol} {c.portfolio_trend_direction}
              </span>
              <span className="text-[16px] font-semibold tabular-nums text-[color:var(--t1)]">
                {formatPct(c.portfolio_avg_pass_rate)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ObjectionBankTab({
  summary,
  categories,
  heatmap,
  onJumpModule,
}: {
  summary: {
    category_count: number;
    weakest_name?: string | null;
    weakest_avg: number;
    market_signal_count: number;
    market_signal_names: string[];
  };
  categories: ObjectionCategory[];
  heatmap: ObjectionHeatmap;
  onJumpModule?: () => void;
}) {
  const [mode, setMode] = useState<'heatmap' | 'list'>('heatmap');
  const [cell, setCell] = useState<{ categoryId: string; storeId: string } | null>(null);

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]"
        role="status"
      >
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {summary.category_count} objection categories
        </span>
        {summary.weakest_name ? (
          <span>
            Weakest{' '}
            <span className="font-semibold text-[color:var(--t1)]">{summary.weakest_name}</span>{' '}
            ({formatPct(summary.weakest_avg)})
          </span>
        ) : null}
        {summary.market_signal_count > 0 ? (
          <span className="text-[color:var(--a)]">
            Market signal: rising frequency + falling pass —{' '}
            {summary.market_signal_names.join(', ')}
          </span>
        ) : null}
        <div
          role="group"
          className="ml-auto inline-flex rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] p-0.5"
        >
          <button
            type="button"
            onClick={() => setMode('heatmap')}
            className={cn(
              'rounded-md px-2.5 py-1.5 text-[12px] font-semibold',
              mode === 'heatmap' ? 'bg-[color:var(--s1)] shadow-sm' : 'text-[color:var(--t2)]',
            )}
          >
            Heatmap
          </button>
          <button
            type="button"
            onClick={() => setMode('list')}
            className={cn(
              'rounded-md px-2.5 py-1.5 text-[12px] font-semibold',
              mode === 'list' ? 'bg-[color:var(--s1)] shadow-sm' : 'text-[color:var(--t2)]',
            )}
          >
            Ranked list
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-[11px] text-[color:var(--t3)]">
        {(['strong', 'moderate', 'weak', 'insufficient'] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={cn('size-3 rounded-[3px]', HEAT_META[k].bg)} />
            {HEAT_META[k].label}
          </span>
        ))}
      </div>

      {mode === 'heatmap' ? (
        <Heatmap
          heatmap={heatmap}
          onCellClick={(categoryId, storeId) => setCell({ categoryId, storeId })}
        />
      ) : (
        <ListView categories={categories} />
      )}

      {cell ? (
        <CellDetailPanel
          categoryId={cell.categoryId}
          storeId={cell.storeId}
          onClose={() => setCell(null)}
          onJumpModule={onJumpModule}
        />
      ) : null}
    </div>
  );
}
