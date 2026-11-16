'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, ChevronRight, LayoutGrid, List, Search } from 'lucide-react';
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
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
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

function moduleGridStatus(module: HatchModule): { label: string; className: string } | null {
  if (module.flagged_for_review) {
    return {
      label: 'Needs review',
      className:
        'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s3))] text-[color:var(--r)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--r)_22%,transparent)]',
    };
  }
  if (module.unadopted) {
    return {
      label: 'Unused',
      className:
        'bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s3))] text-[color:var(--a)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--a)_22%,transparent)]',
    };
  }
  if (module.gathering_data) {
    return {
      label: 'Gathering data',
      className: 'bg-[color:var(--s3)] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
    };
  }
  if (module.recently_updated) {
    return {
      label: 'Updated',
      className:
        'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]',
    };
  }
  return null;
}

function ModuleCard({
  module,
  onDetail,
}: {
  module: HatchModule;
  onDetail: () => void;
}) {
  const trend = trendArrow(module.completion_trend);
  const status = moduleGridStatus(module);
  const tags = [
    module.tags.objection_type,
    module.tags.product_line,
    module.tags.onboarding_stage,
  ].filter(Boolean);

  const callout =
    module.flagged_for_review && module.flag_reason
      ? trainingDnaOwnerCopy(module.flag_reason)
      : module.unadopted && module.unadopted_reason
        ? trainingDnaOwnerCopy(module.unadopted_reason)
        : module.gathering_data && module.gathering_reason
          ? trainingDnaOwnerCopy(module.gathering_reason)
          : null;

  const completionPct = Math.min(100, Math.max(0, Math.round(module.completion_rate)));

  return (
    <article
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'group flex h-full min-h-[248px] cursor-pointer flex-col p-5 transition-[border-color,box-shadow,transform] duration-200',
        'hover:border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))]',
        'hover:shadow-[0_6px_22px_rgba(15,23,42,0.07)] dark:hover:shadow-md',
        'focus-within:ring-2 focus-within:ring-[color:var(--blue)]/25',
      )}
      onClick={onDetail}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onDetail();
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 min-w-0 flex-1 text-left text-sn-base font-semibold tracking-tight text-[color:var(--t1)] [hyphens:none]">
          {module.title}
        </h3>
        {status ? (
          <span
            className={cn(
              'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.05em]',
              status.className,
            )}
          >
            {status.label}
          </span>
        ) : null}
      </div>

      {tags.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span
              key={String(t)}
              className="rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]"
            >
              {t}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-sn-xs text-[color:var(--t2)]">
          <span>Completion</span>
          <span className={cn('font-semibold tabular-nums', trend.className)}>
            {formatPct(module.completion_rate)}
            <span className="ml-1" aria-hidden>
              {trend.symbol}
            </span>
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))] ring-1 ring-inset ring-[color:var(--line2)]">
          <div
            className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 divide-x divide-[color:var(--line2)] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-1 py-3">
        {[
          { label: 'Quiz', value: formatPct(module.avg_quiz_score) },
          { label: 'Roleplay', value: formatPct(module.avg_roleplay_pass_rate) },
          {
            label: 'Stores',
            value: `${module.adoption_count}/${module.store_count}`,
          },
        ].map((m) => (
          <div key={m.label} className="px-2 text-center first:pl-3 last:pr-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {m.label}
            </p>
            <p className="mt-0.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
              {m.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <MiniSpark
          values={module.pass_rate_history}
          className="text-[color:var(--blue)] opacity-80 group-hover:opacity-100"
        />
        <span className="text-sn-xs text-[color:var(--t3)]">Pass rate trend</span>
      </div>

      {callout ? (
        <p className="mt-3 line-clamp-2 text-left text-sn-xs leading-relaxed text-[color:var(--t2)] [hyphens:none]">
          <AlertTriangle className="mr-1 inline size-3 shrink-0 text-[color:var(--a)]" aria-hidden />
          {callout}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[color:var(--line2)] pt-4">
        <span className="text-sn-sm font-semibold text-[color:var(--blue)] group-hover:underline">
          View module
        </span>
        <ChevronRight
          className="size-4 text-[color:var(--t3)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
          aria-hidden
        />
      </div>
    </article>
  );
}

const DRAWER_SECONDARY_BTN = cn(
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-sn-sm font-semibold',
  'text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
);

function ModuleDetailPanel({
  module,
  open,
  onClose,
  onOpenCourseLibrary,
}: {
  module: HatchModule;
  open: boolean;
  onClose: () => void;
  onOpenCourseLibrary?: () => void;
}) {
  const tags = [
    module.tags.objection_type,
    module.tags.product_line,
    module.tags.onboarding_stage,
  ].filter(Boolean);
  const trend = trendArrow(module.completion_trend);

  const callout =
    module.flagged_for_review && module.flag_reason
      ? trainingDnaOwnerCopy(module.flag_reason)
      : module.unadopted && module.unadopted_reason
        ? trainingDnaOwnerCopy(module.unadopted_reason)
        : module.gathering_data && module.gathering_reason
          ? trainingDnaOwnerCopy(module.gathering_reason)
          : null;

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={module.title}
      subtitle={
        tags.length > 0 ? tags.join(' · ') : `${module.adoption_count} of ${module.store_count} stores`
      }
      widthClassName="max-w-xl"
    >
      <div className="flex flex-col gap-5 pb-2">
        {callout ? (
          <div className="rounded-[12px] border border-[color:var(--ab)]/40 bg-[color:var(--at)]/30 px-4 py-3">
            <p className="text-sn-sm leading-relaxed text-[color:var(--t1)] [hyphens:none]">{callout}</p>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Completion', value: formatPct(module.completion_rate) },
            { label: 'Quiz avg', value: formatPct(module.avg_quiz_score) },
            { label: 'Roleplay', value: formatPct(module.avg_roleplay_pass_rate) },
            {
              label: 'Adoption',
              value: `${module.adoption_count}/${module.store_count}`,
            },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-1.5"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                {s.label}
              </span>
              <span className="ml-1.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                {s.value}
              </span>
            </div>
          ))}
          {module.completion_trend !== 0 ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-1.5 text-sn-sm font-semibold tabular-nums',
                trend.className,
              )}
            >
              <span aria-hidden>{trend.symbol}</span>
              {trend.label}
            </span>
          ) : null}
        </div>

        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4')}>
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Content preview</p>
          <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)] [hyphens:none]">
            {module.content_preview || 'No preview available for this module.'}
          </p>
          <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
            Published {formatRelativeDate(module.published_at)}
            <span className="mx-1.5" aria-hidden>
              ·
            </span>
            Updated {formatRelativeDate(module.last_updated_at)}
          </p>
        </div>

        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex items-center justify-between gap-4 p-4')}>
          <div>
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Pass rate trend</p>
            <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">Recent roleplay pass rates</p>
          </div>
          <MiniSpark values={module.pass_rate_history} className="text-[color:var(--blue)]" />
        </div>

        <div>
          <p className="mb-3 text-sn-sm font-semibold text-[color:var(--t1)]">By store</p>
          <div className={OWNER_TABLE_SHELL_CLASS}>
            <Table className="min-w-[420px] text-left" containerClassName="overflow-visible">
              <TableHeader>
                <TeamTableHeadRow>
                  <TeamTableHeadCell>Store</TeamTableHeadCell>
                  <TeamTableHeadCell>Completion</TeamTableHeadCell>
                  <TeamTableHeadCell>Quiz</TeamTableHeadCell>
                  <TeamTableHeadCell>Roleplay</TeamTableHeadCell>
                </TeamTableHeadRow>
              </TableHeader>
              <TableBody>
                {module.store_performance.map((s, i) => (
                  <TeamTableDataRow key={s.store_id} index={i}>
                    <TeamTableCell>
                      <span className="font-medium text-[color:var(--t1)]">{s.store_name}</span>
                      {!s.is_active ? (
                        <span className="ml-1.5 text-sn-xs text-[color:var(--t3)]">inactive</span>
                      ) : null}
                    </TeamTableCell>
                    <TeamTableCell className="tabular-nums text-[color:var(--t2)]">
                      {formatPct(s.completion_rate)}
                    </TeamTableCell>
                    <TeamTableCell className="tabular-nums text-[color:var(--t2)]">
                      {formatPct(s.quiz_score)}
                    </TeamTableCell>
                    <TeamTableCell className="tabular-nums text-[color:var(--t2)]">
                      {formatPct(s.roleplay_pass_rate)}
                    </TeamTableCell>
                  </TeamTableDataRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[color:var(--line2)] pt-4">
          {onOpenCourseLibrary ? (
            <button type="button" className={SETTINGS_PRIMARY_BUTTON} onClick={onOpenCourseLibrary}>
              Open course library
            </button>
          ) : (
            <Link href="/library" className={SETTINGS_PRIMARY_BUTTON}>
              Open course library
            </Link>
          )}
          <button type="button" className={DRAWER_SECONDARY_BTN} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </OwnerSideDrawer>
  );
}

export function ModuleLibraryTab({
  summary,
  items,
  filterOptions,
  onOpenCourseLibrary,
}: {
  summary: ModulesSummary;
  items: HatchModule[];
  filterOptions: {
    objection_types: string[];
    product_lines: string[];
    onboarding_stages: string[];
  };
  onOpenCourseLibrary?: () => void;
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((m) => (
            <ModuleCard key={m.id} module={m} onDetail={() => setDetail(m)} />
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
          open={detail != null}
          onClose={() => setDetail(null)}
          onOpenCourseLibrary={
            onOpenCourseLibrary
              ? () => {
                  setDetail(null);
                  onOpenCourseLibrary();
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
