'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { ClipboardCheck } from 'lucide-react';
import { OWNER_TABLE_SHELL_CLASS } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
} from '@/features/team/TeamTablePanel';
import { cn } from '@/lib/utils';
import {
  fetchObjectionCell,
  type ObjectionCategory,
  type ObjectionHeatmap,
} from '../api';
import {
  DNA_CHIP,
  DNA_CHIP_OFF,
  DNA_CHIP_ON,
  HEAT_META,
  MiniSpark,
  formatPct,
  trendArrow,
  TRAINING_DNA_TABLE_EMPTY,
  trainingDnaOwnerCopy,
} from '../shared';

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
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Cell detail
            </p>
            {detail.data ? (
              <h2 className="mt-0.5 text-sn-md font-semibold text-[color:var(--t1)]">
                {detail.data.objection_name} · {detail.data.store_name}
              </h2>
            ) : (
              <h2 className="mt-0.5 text-sn-md font-semibold text-[color:var(--t1)]">
                Cell detail
              </h2>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sn-sm">
            Close
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {detail.isLoading ? null : detail.error || !detail.data ? (
            <p className="text-sn-sm text-[color:var(--t2)]">Could not load this cell.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                  <p className="text-sn-xs text-[color:var(--t3)]">Pass rate</p>
                  <p className="text-sn-lg font-semibold tabular-nums text-[color:var(--t1)]">
                    {detail.data.pass_rate == null
                      ? '0'
                      : formatPct(detail.data.pass_rate)}
                  </p>
                  <p className="text-sn-xs text-[color:var(--t3)]">
                    {detail.data.attempt_volume} attempts · {detail.data.level}
                  </p>
                </div>
                <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                  <p className="text-sn-xs text-[color:var(--t3)]">Cell trend (90d)</p>
                  <div className="mt-1 flex items-center gap-2">
                    <MiniSpark
                      values={detail.data.cell_trend_90d}
                      className="text-[color:var(--blue)]"
                    />
                    <span
                      className={cn(
                        'text-sn-xs font-semibold',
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
                <p className="text-sn-xs font-semibold text-[color:var(--t1)]">
                  Objection frequency · {detail.data.frequency_trend}
                </p>
                <MiniSpark
                  values={detail.data.frequency_data_90d}
                  className="mt-2 text-[color:var(--a)]"
                />
                {detail.data.frequency_trend === 'rising' &&
                detail.data.cell_trend_direction === 'falling' ? (
                  <p className="mt-2 text-sn-xs text-[color:var(--r)]">
                    Rising frequency and falling pass rate. Highest priority.
                  </p>
                ) : null}
              </div>

              <div>
                <p className="mb-2 text-sn-xs font-semibold text-[color:var(--t1)]">
                  Weak reps at this store
                </p>
                {detail.data.weak_reps.length === 0 ? (
                  <p className="text-sn-xs text-[color:var(--t3)]">No weak reps flagged here.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.data.weak_reps.map((r) => (
                      <li
                        key={r.rep_id}
                        className="flex items-center justify-between rounded-[6px] border border-[color:var(--line2)] px-3 py-2 text-sn-xs"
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
                  className="text-sn-xs font-semibold text-[color:var(--blue)] underline"
                >
                  Related module: {detail.data.related_module_title}
                </button>
              ) : null}

              <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Suggested action
                </p>
                <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  {trainingDnaOwnerCopy(detail.data.suggested_action.label)}
                </p>
                {detail.data.suggested_action.route === 'coaching' ? (
                  <Link
                    href="/owner/managers"
                    className="mt-2 inline-flex rounded-[6px] bg-[color:var(--blue)] px-3 py-1.5 text-sn-xs font-semibold text-white"
                  >
                    Open Coaching & Actions
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onJumpModule}
                    className="mt-2 inline-flex rounded-[6px] bg-[color:var(--blue)] px-3 py-1.5 text-sn-xs font-semibold text-white"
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
      <PeoplePanel>
        <p className="text-center text-sn-sm text-[color:var(--t2)]">
          Add stores to see the objection heatmap.
        </p>
      </PeoplePanel>
    );
  }

  return (
    <div className={OWNER_TABLE_SHELL_CLASS}>
      <div className="overflow-x-auto">
        <Table
          className="min-w-[640px] table-fixed text-left"
          containerClassName="overflow-visible"
        >
          <colgroup>
            <col className="w-[14rem]" />
            {heatmap.stores.map((s) => (
              <col key={s.id} className="w-[5rem]" />
            ))}
            <col className="w-[6.5rem]" />
          </colgroup>
          <TableHeader>
            <TeamTableHeadRow>
              <TeamTableHeadCell className="sticky left-0 z-10 bg-[color:var(--s2)]">
                Objection
              </TeamTableHeadCell>
              {heatmap.stores.map((s) => (
                <TeamTableHeadCell
                  key={s.id}
                  title={s.name}
                  className="px-2 text-center text-sn-xs leading-tight"
                >
                  <span className="mx-auto block w-full truncate">{s.name}</span>
                </TeamTableHeadCell>
              ))}
              <TeamTableHeadCell className="text-center">Portfolio</TeamTableHeadCell>
            </TeamTableHeadRow>
          </TableHeader>
          <TableBody>
            {heatmap.rows.map((row, index) => {
              const trend = trendArrow(row.portfolio_trend_delta);
              return (
                <AnimatedTableRow key={row.objection_category_id} index={index}>
                  <TeamTableCell
                    compact
                    className="sticky left-0 z-10 bg-[color:var(--s2)] font-medium text-[color:var(--t1)]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{row.name}</span>
                      <span
                        className={cn('shrink-0 text-sn-xs', trend.className)}
                        title="90d portfolio trend"
                      >
                        {trend.symbol}
                      </span>
                      <MiniSpark
                        values={row.portfolio_trend_90d}
                        className="hidden shrink-0 text-[color:var(--t3)] sm:inline"
                      />
                    </div>
                  </TeamTableCell>
                  {row.cells.map((cell) => {
                    const meta = HEAT_META[cell.level] ?? HEAT_META.insufficient;
                    return (
                      <TeamTableCell
                        key={cell.store_id}
                        compact
                        className="px-2 text-center align-middle"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onCellClick(cell.objection_category_id, cell.store_id)
                          }
                          className={cn(
                            'mx-auto flex h-10 w-full max-w-[3.75rem] flex-col items-center justify-center rounded-[8px] transition-colors',
                            meta.bg,
                          )}
                          title={
                            cell.level === 'insufficient'
                              ? 'Not enough data'
                              : `${formatPct(cell.pass_rate ?? 0)} · ${cell.attempt_volume} attempts`
                          }
                        >
                          {cell.level === 'insufficient' ? (
                            <span className="text-sn-xs text-[color:var(--t1)]/65">{TRAINING_DNA_TABLE_EMPTY}</span>
                          ) : (
                            <span
                              className={cn(
                                'text-sn-base font-semibold tabular-nums',
                                meta.text,
                              )}
                            >
                              {Math.round(cell.pass_rate ?? 0)}
                            </span>
                          )}
                        </button>
                      </TeamTableCell>
                    );
                  })}
                  <TeamTableCell
                    compact
                    className="text-center font-semibold tabular-nums text-[color:var(--t1)]"
                  >
                    {formatPct(row.portfolio_avg_pass_rate)}
                  </TeamTableCell>
                </AnimatedTableRow>
              );
            })}
            <TableRow className="border-b-0 bg-[color:var(--s2)]/40 hover:bg-[color:var(--s2)]/40">
              <TeamTableCell
                compact
                className="sticky left-0 z-10 bg-[color:var(--s2)] text-sn-base font-semibold text-[color:var(--t1)]"
              >
                Store avg
              </TeamTableCell>
              {heatmap.stores.map((s) => {
                const avg = colAvg.get(s.id);
                return (
                  <TeamTableCell
                    key={s.id}
                    compact
                    className="px-2 text-center font-semibold tabular-nums text-[color:var(--t1)]"
                  >
                    {avg == null ? TRAINING_DNA_TABLE_EMPTY : Math.round(avg)}
                  </TeamTableCell>
                );
              })}
              <TeamTableCell compact>{null}</TeamTableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function ListView({ categories }: { categories: ObjectionCategory[] }) {
  return (
    <PeoplePanel padded={false} className="overflow-hidden">
      {categories.map((c) => {
        const trend = trendArrow(c.portfolio_trend_delta);
        return (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4 last:border-b-0 sm:px-6"
          >
            <div className="min-w-0">
              <p className="text-sn-base font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
                {c.name}
              </p>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                {c.weak_store_count} stores weak · frequency {c.frequency_trend}
                {c.is_new ? ' · new category' : ''}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <MiniSpark values={c.portfolio_trend_90d} className="text-[color:var(--blue)]" />
              <span className={cn('text-sn-sm font-semibold', trend.className)}>
                {trend.symbol} {c.portfolio_trend_direction}
              </span>
              <span className="text-sn-md font-semibold tabular-nums text-[color:var(--t1)]">
                {formatPct(c.portfolio_avg_pass_rate)}
              </span>
            </div>
          </div>
        );
      })}
    </PeoplePanel>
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
    weakest_avg: number | null;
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
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t1)]/80">
          {summary.category_count} objection categories
          {summary.weakest_name
            ? ` · weakest ${summary.weakest_name}${
                summary.weakest_avg != null ? ` (${formatPct(summary.weakest_avg)})` : ''
              }`
            : ''}
          {summary.market_signal_count > 0
            ? ` · market signal: ${summary.market_signal_names.join(', ')}`
            : ''}
        </p>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="View mode">
          <button
            type="button"
            onClick={() => setMode('heatmap')}
            className={cn(DNA_CHIP, mode === 'heatmap' ? DNA_CHIP_ON : DNA_CHIP_OFF)}
          >
            Heatmap
          </button>
          <button
            type="button"
            onClick={() => setMode('list')}
            className={cn(DNA_CHIP, mode === 'list' ? DNA_CHIP_ON : DNA_CHIP_OFF)}
          >
            Ranked list
          </button>
        </div>
      </div>

      {categories.length === 0 ? (
        <PeoplePanel>
          <PeopleEmptyState
            icon={ClipboardCheck}
            title="No objection categories yet"
            detail="Talk tracks from Company Information, scores from store training. Add objections there and assign training to your teams."
          />
        </PeoplePanel>
      ) : (
        <>
      <div className="flex flex-wrap gap-3 text-sn-xs text-[color:var(--t2)]">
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
        </>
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
