'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, ClipboardCheck, Dna } from 'lucide-react';
import {
  fetchDnaDiff,
  fetchTrainingDna,
  ownerTrainingDnaQueryKey,
  restoreDnaVersion,
  type DnaDiff,
} from './api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';
import { DnaManagerTab } from './dna/DnaManagerTab';
import { ModuleLibraryTab } from './modules/ModuleLibraryTab';
import { ObjectionBankTab } from './objections/ObjectionBankTab';

type TabId = 'dna' | 'modules' | 'objections';

const SECTION_TABS = [
  { id: 'dna' as const, label: 'Company DNA Manager', icon: Dna },
  { id: 'modules' as const, label: 'Hatch Module Library', icon: BookOpen },
  { id: 'objections' as const, label: 'Objection Bank', icon: ClipboardCheck },
];

/**
 * Owner Training & Company DNA — same chrome as Benchmarking / Agent Briefing.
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

  if (training.isLoading) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading training & DNA" variant="embedded" />
      </div>
    );
  }

  if (training.error || !training.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Training & Company DNA
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(training.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  const data = training.data;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
          Owner · Executive Suite
        </p>
        <h1 className="mt-1 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
          Training & Company DNA
        </h1>
        <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
          Audit DNA freshness, module health, and objection weakness for {data.group_name}.
        </p>
      </header>

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={SECTION_TABS}
          active={tab}
          onChange={setTab}
          ariaLabel="Training & Company DNA sections"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-5 sm:space-y-6" role="tabpanel">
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
    </div>
  );
}
