'use client';

import { useMemo, useState } from 'react';
import { LayoutGrid, List, Search } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import type { HatchModule, ModulesSummary } from '../api';
import { MiniSpark, formatPct, formatRelativeDate, trendArrow } from '../shared';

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

  return (
    <article className="flex h-full flex-col rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3.5">
      <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">{module.title}</h3>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {tags.map((t) => (
          <span
            key={String(t)}
            className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t3)]"
          >
            {t}
          </span>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[11px] text-[color:var(--t3)]">Completion</p>
          <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(module.completion_rate)}
            <span className={cn('ml-1 text-[11px]', trend.className)}>
              {trend.symbol}
            </span>
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[color:var(--t3)]">Quiz</p>
          <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(module.avg_quiz_score)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[color:var(--t3)]">Roleplay</p>
          <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(module.avg_roleplay_pass_rate)}
          </p>
        </div>
      </div>

      <p className="mt-2 text-[12px] text-[color:var(--t3)]">
        Used by {module.adoption_count} of {module.store_count} stores
        {module.recently_updated ? ' · Recently updated' : ''}
      </p>

      {module.flagged_for_review && module.flag_reason ? (
        <p className="mt-2 rounded-[6px] border border-[color:var(--r)]/25 bg-[color:var(--r)]/5 px-3 py-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
          {module.flag_reason}
        </p>
      ) : null}
      {module.unadopted && module.unadopted_reason ? (
        <p className="mt-2 rounded-[6px] border border-[color:var(--a)]/25 bg-[color:var(--a)]/5 px-3 py-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
          {module.unadopted_reason}
        </p>
      ) : null}
      {module.gathering_data && module.gathering_reason ? (
        <p className="mt-2 text-[12px] text-[color:var(--t3)]">{module.gathering_reason}</p>
      ) : null}

      <div className="mt-auto flex flex-wrap gap-2 pt-3">
        <button
          type="button"
          onClick={onDetail}
          className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1.5 text-[12px] font-medium"
        >
          View Module Detail
        </button>
        <Link
          href="/library"
          className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)]"
        >
          Edit Content
        </Link>
        <button
          type="button"
          onClick={onCompare}
          className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1.5 text-[12px] font-medium"
        >
          Compare Store Performance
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
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Module detail
            </p>
            <h2 className="mt-0.5 text-[16px] font-semibold text-[color:var(--t1)]">{module.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-[13px]">
            Close
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Content preview (read-only)
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
              {module.content_preview}
            </p>
            <p className="mt-2 text-[11px] text-[color:var(--t3)]">
              Published {formatRelativeDate(module.published_at)} · Updated{' '}
              {formatRelativeDate(module.last_updated_at)}
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[12px] font-semibold text-[color:var(--t1)]">Pass-rate trend</p>
              <MiniSpark
                values={module.pass_rate_history}
                className="text-[color:var(--blue)]"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[color:var(--line2)]">
            <table className="w-full min-w-[400px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)] text-[10px] uppercase tracking-[0.06em] text-[color:var(--t3)]">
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
                        <span className="ml-1 text-[10px] text-[color:var(--t3)]">inactive</span>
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
              className="text-[12px] font-semibold text-[color:var(--blue)] underline"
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
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [status, setStatus] = useState<'all' | 'flagged' | 'recently_updated'>('all');
  const [objectionType, setObjectionType] = useState('');
  const [productLine, setProductLine] = useState('');
  const [stage, setStage] = useState('');
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<HatchModule | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((m) => {
      if (status === 'flagged' && !(m.flagged_for_review || m.unadopted)) return false;
      if (status === 'recently_updated' && !m.recently_updated) return false;
      if (objectionType && m.tags.objection_type !== objectionType) return false;
      if (productLine && m.tags.product_line !== productLine) return false;
      if (stage && m.tags.onboarding_stage !== stage) return false;
      if (q && !m.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, status, objectionType, productLine, stage, query]);

  const selectClass = cn(SETTINGS_INPUT_CLASS, 'w-full min-w-0 py-2 sm:w-auto sm:min-w-[9rem]');

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]"
        role="status"
      >
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {summary.total_modules} modules
        </span>
        <span>
          Flagged{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {summary.flagged_count}
          </span>
        </span>
        <span>
          Avg completion{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(summary.avg_completion_rate)}
          </span>
        </span>
        <span>
          Avg roleplay pass{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {formatPct(summary.avg_roleplay_pass_rate)}
          </span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-3">
        <div className="relative min-w-[160px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search modules"
            className={cn(SETTINGS_INPUT_CLASS, 'w-full py-2 pl-8')}
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectClass}>
          <option value="all">All statuses</option>
          <option value="flagged">Flagged for review</option>
          <option value="recently_updated">Recently updated</option>
        </select>
        <select value={objectionType} onChange={(e) => setObjectionType(e.target.value)} className={selectClass}>
          <option value="">Objection type</option>
          {filterOptions.objection_types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select value={productLine} onChange={(e) => setProductLine(e.target.value)} className={selectClass}>
          <option value="">Product line</option>
          {filterOptions.product_lines.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select value={stage} onChange={(e) => setStage(e.target.value)} className={selectClass}>
          <option value="">Onboarding stage</option>
          {filterOptions.onboarding_stages.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold',
              view === 'grid' ? 'bg-[color:var(--s1)] shadow-sm' : 'text-[color:var(--t2)]',
            )}
          >
            <LayoutGrid className="size-3.5" /> Grid
          </button>
          <button
            type="button"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold',
              view === 'list' ? 'bg-[color:var(--s1)] shadow-sm' : 'text-[color:var(--t2)]',
            )}
          >
            <List className="size-3.5" /> List
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-8 text-center text-[13px] text-[color:var(--t3)]">
          No modules match these filters.
        </p>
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
        <div className="overflow-x-auto rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[color:var(--line2)] text-[11px] uppercase tracking-[0.06em] text-[color:var(--t3)]">
                <th className="px-4 py-3">Module</th>
                <th className="px-3 py-3">Completion</th>
                <th className="px-3 py-3">Quiz</th>
                <th className="px-3 py-3">Roleplay</th>
                <th className="px-3 py-3">Adoption</th>
                <th className="px-4 py-3">Flag</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => (
                <tr
                  key={m.id}
                  className="cursor-pointer border-b border-[color:var(--line2)] last:border-0 hover:bg-[color:var(--s1)]"
                  onClick={() => setDetail(m)}
                >
                  <td className="px-4 py-3 font-medium text-[color:var(--t1)]">{m.title}</td>
                  <td className="px-3 py-3 tabular-nums">{formatPct(m.completion_rate)}</td>
                  <td className="px-3 py-3 tabular-nums">{formatPct(m.avg_quiz_score)}</td>
                  <td className="px-3 py-3 tabular-nums">{formatPct(m.avg_roleplay_pass_rate)}</td>
                  <td className="px-3 py-3 tabular-nums">
                    {m.adoption_count}/{m.store_count}
                  </td>
                  <td className="px-4 py-3 text-[12px] text-[color:var(--t2)]">
                    {m.flagged_for_review
                      ? 'Content issue'
                      : m.unadopted
                        ? 'Unused'
                        : m.gathering_data
                          ? 'Gathering'
                          : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
