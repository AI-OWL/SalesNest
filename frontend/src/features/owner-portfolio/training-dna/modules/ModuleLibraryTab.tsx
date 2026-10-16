'use client';

import { useMemo, useState } from 'react';
import { BookOpen, LayoutGrid, List, Search } from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import {
  OWNER_TABLE_SHELL_CLASS,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  TeamTableHeadRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  Table,
  TableBody,
  TableHeader,
} from '@/components/ui/animated-table';
import { cn } from '@/lib/utils';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import type { HatchModule, ModulesSummary } from '../api';
import {
  DNA_CHIP,
  DNA_CHIP_OFF,
  DNA_CHIP_ON,
  MiniSpark,
  formatPct,
  formatRelativeDate,
  moduleNeedsReview,
  trainingDnaOwnerCopy,
  trendArrow,
} from '../shared';

function ModuleCard({
  module,
  onDetail,
  onCompare,
}: {
  module: HatchModule;
  onDetail: () => void;
  onCompare: () => void;
}) {
  const trend = trendArrow(module.completion_trend);
  const tags = [
    module.tags.objection_type,
    module.tags.product_line,
    module.tags.onboarding_stage,
  ].filter(Boolean);

  const callout =
    module.flagged_for_review && module.flag_reason
      ? {
          text: trainingDnaOwnerCopy(module.flag_reason),
          className: 'bg-[color:var(--r)]/10 text-[color:var(--t2)]',
        }
      : module.unadopted && module.unadopted_reason
        ? {
            text: trainingDnaOwnerCopy(module.unadopted_reason),
            className: 'bg-[color:var(--a)]/10 text-[color:var(--t2)]',
          }
        : null;

  const gatheringLine =
    module.gathering_data && module.gathering_reason
      ? trainingDnaOwnerCopy(module.gathering_reason)
      : null;

  return (
    <article className="flex h-full flex-col rounded-[11px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 transition-colors hover:bg-[color:var(--s2)]/25">
      <h3 className="text-sn-base font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
        {module.title}
      </h3>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {tags.map((t) => (
          <span
            key={String(t)}
            className="rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]"
          >
            {t}
          </span>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div>
          <p className="text-sn-xs text-[color:var(--t2)]">Completion</p>
          <p className="mt-0.5 text-sn-base font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(module.completion_rate)}
            <span className={cn('ml-1 text-sn-xs', trend.className)}>{trend.symbol}</span>
          </p>
        </div>
        <div>
          <p className="text-sn-xs text-[color:var(--t2)]">Quiz</p>
          <p className="mt-0.5 text-sn-base font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(module.avg_quiz_score)}
          </p>
        </div>
        <div>
          <p className="text-sn-xs text-[color:var(--t2)]">Roleplay</p>
          <p className="mt-0.5 text-sn-base font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(module.avg_roleplay_pass_rate)}
          </p>
        </div>
      </div>

      <p className="mt-3 text-sn-sm text-[color:var(--t2)]">
        Used by {module.adoption_count} of {module.store_count} stores
        {module.recently_updated ? ' · Recently updated' : ''}
      </p>

      {callout ? (
        <p className={cn('mt-2.5 text-sn-sm leading-relaxed', callout.className)}>
          {callout.text}
        </p>
      ) : null}
      {gatheringLine ? (
        <p className="mt-2 text-sn-sm text-[color:var(--t3)]">{gatheringLine}</p>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-4">
        <button
          type="button"
          onClick={onDetail}
          className="text-sn-sm font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)] hover:underline"
        >
          View detail
        </button>
        <Link
          href="/library"
          className="text-sn-sm font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)] hover:underline"
        >
          Edit content
        </Link>
        <button
          type="button"
          onClick={onCompare}
          className="text-sn-sm font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)] hover:underline"
        >
          Compare stores
        </button>
      </div>
    </article>
  );
}

function ModuleDetailPanel({
  module,
  onClose,
  onJumpObjection,
}: {
  module: HatchModule;
  onClose: () => void;
  onJumpObjection?: (id: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal>
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)] shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Module detail
            </p>
            <h2 className="mt-0.5 text-sn-md font-semibold text-[color:var(--t1)]">{module.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sn-sm">
            Close
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Content preview (read-only)
            </p>
            <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              {module.content_preview}
            </p>
            <p className="mt-2 text-sn-xs text-[color:var(--t3)]">
              Published {formatRelativeDate(module.published_at)} · Updated{' '}
              {formatRelativeDate(module.last_updated_at)}
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sn-xs font-semibold text-[color:var(--t1)]">Pass rate trend</p>
              <MiniSpark
                values={module.pass_rate_history}
                className="text-[color:var(--blue)]"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[color:var(--line2)]">
            <table className="sn-table-05 w-full min-w-[400px] text-left text-sn-xs">
              <thead>
                <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)] text-sn-xs uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  <th className="px-3 py-2">Store</th>
                  <th className="px-3 py-2">Completion</th>
                  <th className="px-3 py-2">Quiz</th>
                  <th className="px-3 py-2">Roleplay</th>
                </tr>
              </thead>
              <tbody>
                {module.store_performance.map((s) => (
                  <tr key={s.store_id} className="border-b border-[color:var(--line2)] last:border-0">
                    <td className="px-3 py-2 font-medium text-[color:var(--t1)]">
                      {s.store_name}
                      {!s.is_active ? (
                        <span className="ml-1 text-sn-xs text-[color:var(--t3)]">inactive</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{formatPct(s.completion_rate)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatPct(s.quiz_score)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatPct(s.roleplay_pass_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {module.related_objection_category_id && module.related_objection_name ? (
            <button
              type="button"
              onClick={() => onJumpObjection?.(module.related_objection_category_id!)}
              className="text-sn-xs font-semibold text-[color:var(--blue)] underline"
            >
              Related objection: {module.related_objection_name}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ModuleLibraryTab({
  summary,
  items,
  filterOptions,
  onJumpObjection,
}: {
  summary: ModulesSummary;
  items: HatchModule[];
  filterOptions: {
    objection_types: string[];
    product_lines: string[];
    onboarding_stages: string[];
  };
  onJumpObjection?: (id: string) => void;
}) {
  const [view, setView] = useState<'grid' | 'list'>('list');
  const [status, setStatus] = useState<'all' | 'flagged' | 'recently_updated'>('all');
  const [objectionType, setObjectionType] = useState('');
  const [productLine, setProductLine] = useState('');
  const [stage, setStage] = useState('');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<HatchModule | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((m) => {
      if (status === 'flagged' && !moduleNeedsReview(m)) return false;
      if (status === 'recently_updated' && !m.recently_updated) return false;
      if (objectionType && m.tags.objection_type !== objectionType) return false;
      if (productLine && m.tags.product_line !== productLine) return false;
      if (stage && m.tags.onboarding_stage !== stage) return false;
      if (q && !m.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, status, objectionType, productLine, stage, query]);

  const filtersActive =
    status !== 'all' || objectionType || productLine || stage || query;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t1)]/80">
          {summary.total_modules} modules · {summary.flagged_count} flagged · avg completion{' '}
          {formatPct(summary.avg_completion_rate)} · avg practice pass{' '}
          {formatPct(summary.avg_roleplay_pass_rate)}
        </p>
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex rounded-full bg-[color:var(--s2)] p-1 ring-1 ring-[color:var(--line2)]"
        >
          <button
            type="button"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sn-sm font-semibold',
              view === 'list'
                ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                : 'text-[color:var(--t2)]',
            )}
          >
            <List className="size-3.5" /> List
          </button>
          <button
            type="button"
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sn-sm font-semibold',
              view === 'grid'
                ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                : 'text-[color:var(--t2)]',
            )}
          >
            <LayoutGrid className="size-3.5" /> Grid
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full min-w-[180px] sm:max-w-[240px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search modules"
              className="h-9 rounded-xl border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-sn-sm shadow-none"
              aria-label="Search modules"
            />
          </div>
          <OwnerSelect
            value={objectionType}
            onValueChange={setObjectionType}
            options={[
              { value: '', label: 'Objection type' },
              ...filterOptions.objection_types.map((t) => ({ value: t, label: t })),
            ]}
            ariaLabel="Filter by objection type"
            size="sm"
          />
          <OwnerSelect
            value={productLine}
            onValueChange={setProductLine}
            options={[
              { value: '', label: 'Product line' },
              ...filterOptions.product_lines.map((t) => ({ value: t, label: t })),
            ]}
            ariaLabel="Filter by product line"
            size="sm"
          />
          <OwnerSelect
            value={stage}
            onValueChange={setStage}
            options={[
              { value: '', label: 'Onboarding stage' },
              ...filterOptions.onboarding_stages.map((t) => ({ value: t, label: t })),
            ]}
            ariaLabel="Filter by onboarding stage"
            size="sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'flagged', label: 'Flagged' },
              { id: 'recently_updated', label: 'Recently updated' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatus(s.id)}
              className={cn(DNA_CHIP, status === s.id ? DNA_CHIP_ON : DNA_CHIP_OFF)}
            >
              {s.label}
            </button>
          ))}
          {filtersActive ? (
            <button
              type="button"
              className="ml-auto text-sn-sm font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => {
                setStatus('all');
                setObjectionType('');
                setProductLine('');
                setStage('');
                setQuery('');
              }}
            >
              Clear filters
            </button>
          ) : (
            <p className="ml-auto text-sn-sm text-[color:var(--t2)]">
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                {filtered.length}
              </span>{' '}
              showing
            </p>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <PeoplePanel>
          <PeopleEmptyState
            icon={BookOpen}
            title="No Hatch modules in this scope"
            detail="Modules come from live LMS data for the selected branch. Publish training in Hatch to see them here."
          />
        </PeoplePanel>
      ) : filtered.length === 0 ? (
        <PeoplePanel>
          <PeopleEmptyState
            icon={BookOpen}
            title="No modules match"
            detail="Try another filter or clear search."
          />
        </PeoplePanel>
      ) : view === 'grid' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => (
            <ModuleCard
              key={m.id}
              module={m}
              onDetail={() => setDetail(m)}
              onCompare={() => setDetail(m)}
            />
          ))}
        </div>
      ) : (
        <div className={OWNER_TABLE_SHELL_CLASS}>
          <Table className="min-w-[720px] text-left" containerClassName="overflow-visible">
            <TableHeader>
              <TeamTableHeadRow>
                <TeamTableHeadCell>Module</TeamTableHeadCell>
                <TeamTableHeadCell>Completion</TeamTableHeadCell>
                <TeamTableHeadCell>Quiz</TeamTableHeadCell>
                <TeamTableHeadCell>Roleplay</TeamTableHeadCell>
                <TeamTableHeadCell>Adoption</TeamTableHeadCell>
                <TeamTableHeadCell>Flag</TeamTableHeadCell>
              </TeamTableHeadRow>
            </TableHeader>
            <TableBody>
              {filtered.map((m, i) => (
                <TeamTableDataRow
                  key={m.id}
                  index={i}
                  className={cn('cursor-pointer')}
                  onClick={() => setDetail(m)}
                >
                  <TeamTableCell className="font-medium text-[color:var(--t1)]">
                    {m.title}
                  </TeamTableCell>
                  <TeamTableCell className="tabular-nums">
                    {formatPct(m.completion_rate)}
                  </TeamTableCell>
                  <TeamTableCell className="tabular-nums">
                    {formatPct(m.avg_quiz_score)}
                  </TeamTableCell>
                  <TeamTableCell className="tabular-nums">
                    {formatPct(m.avg_roleplay_pass_rate)}
                  </TeamTableCell>
                  <TeamTableCell className="tabular-nums">
                    {m.adoption_count}/{m.store_count}
                  </TeamTableCell>
                  <TeamTableCell className="text-sn-sm text-[color:var(--t2)]">
                    {m.flagged_for_review
                      ? 'Content issue'
                      : m.unadopted
                        ? 'Unused'
                        : m.gathering_data
                          ? 'Gathering'
                          : '0'}
                  </TeamTableCell>
                </TeamTableDataRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {detail ? (
        <ModuleDetailPanel
          module={detail}
          onClose={() => setDetail(null)}
          onJumpObjection={onJumpObjection}
        />
      ) : null}
    </div>
  );
}
