'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import {
  fetchDnaDiff,
  fetchTrainingDna,
  ownerTrainingDnaQueryKey,
  restoreDnaVersion,
  type DnaDiff,
} from './api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import {
  A_BODY,
  ViewMotion,
} from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { DnaManagerTab } from './dna/DnaManagerTab';
import { ModuleLibraryTab } from './modules/ModuleLibraryTab';
import { ObjectionBankTab } from './objections/ObjectionBankTab';

type TabId = 'dna' | 'modules' | 'objections';

const TABS: { id: TabId; label: string }[] = [
  { id: 'dna', label: 'Company DNA Manager' },
  { id: 'modules', label: 'Hatch Module Library' },
  { id: 'objections', label: 'Objection Bank' },
];

function TrainingDnaSkeleton() {
  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className="mb-2 h-3 w-52 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="mb-6 h-8 w-72 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="h-11 animate-pulse rounded-xl bg-[color:var(--s3)]" />
      <div className="mt-4 h-14 animate-pulse rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[110px] animate-pulse rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s3)]"
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Owner Training & Company DNA — audit for decay, systemic module weakness,
 * and portfolio objection fingerprints.
 */
export function TrainingDna() {
  const [tab, setTab] = useState<TabId>('dna');
  const [diff, setDiff] = useState<DnaDiff | null>(null);
  const qc = useQueryClient();
  const { activeId } = useOwnerActiveBranch();
  const trainingKey = [...ownerTrainingDnaQueryKey, activeId ?? 'none'] as const;

  const training = useQuery({
    queryKey: trainingKey,
    queryFn: async () => {
      const res = await fetchTrainingDna();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load Training & DNA');
      return res.data;
    },
  });

  const restore = useMutation({
    mutationFn: async ({ itemId, versionId }: { itemId: string; versionId: string }) => {
      const res = await restoreDnaVersion(itemId, versionId, true);
      if (res.error || !res.data) throw new Error(res.error || 'Restore failed');
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(trainingKey, data);
    },
  });

  const loadDiff = async (itemId: string, fromId: string, toId: string) => {
    const res = await fetchDnaDiff(itemId, fromId, toId);
    if (res.error || !res.data) return;
    setDiff(res.data);
  };

  if (training.isLoading) return <TrainingDnaSkeleton />;

  if (training.error || !training.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <p className={A_BODY}>
          Could not load Training & Company DNA. Refresh once — if it stays blank, the API is still
          failing.
        </p>
      </div>
    );
  }

  const data = training.data;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <ViewMotion>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
          Owner · Training & Company DNA
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[32px]">
              Is the material healthy?
            </h1>
            <p className="mt-1 max-w-2xl text-[14px] text-[color:var(--t2)]">
              {data.group_name} — audit for silent DNA decay, multi-store module failures, and
              objection weakness before coaching individuals.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] text-[color:var(--t2)]">
            <BookOpen className="size-3.5 text-[color:var(--blue)]" aria-hidden />
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {data.flagged_stale_count}
            </span>
            DNA flagged
            <span className="text-[color:var(--t3)]">·</span>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {data.modules_flagged_count}
            </span>
            modules flagged
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Training & Company DNA sections"
          className="mt-5 flex flex-wrap gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1"
        >
          {TABS.map((t) => {
            const badge =
              t.id === 'dna'
                ? data.flagged_stale_count
                : t.id === 'modules'
                  ? data.modules_flagged_count
                  : data.objections.summary.market_signal_count;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors',
                  tab === t.id
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {t.label}
                {badge > 0 ? (
                  <span className="rounded-full bg-[color:var(--blue)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-4" role="tabpanel">
          {tab === 'dna' ? (
            <DnaManagerTab
              summary={data.dna.summary}
              items={data.dna.items}
              restoring={restore.isPending}
              diff={diff}
              onRestore={(itemId, versionId) => restore.mutate({ itemId, versionId })}
              onDiff={(itemId, fromId, toId) => {
                void loadDiff(itemId, fromId, toId);
              }}
            />
          ) : null}
          {tab === 'modules' ? (
            <ModuleLibraryTab
              summary={data.modules.summary}
              items={data.modules.items}
              filterOptions={data.modules.filter_options}
              onJumpObjection={() => setTab('objections')}
            />
          ) : null}
          {tab === 'objections' ? (
            <ObjectionBankTab
              summary={data.objections.summary}
              categories={data.objections.categories}
              heatmap={data.objections.heatmap}
              onJumpModule={() => setTab('modules')}
            />
          ) : null}
        </div>
      </ViewMotion>
    </div>
  );
}
