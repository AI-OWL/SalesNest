'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, Flame, Mail } from 'lucide-react';
import {
  actOnDigestEntry,
  bulkApproveActions,
  decideActionItem,
  fetchAgentBriefing,
  ownerBriefingQueryKey,
  ownerBriefingUnreadQueryKey,
  type DigestAction,
} from './api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import { BriefingKpiDrawer } from './BriefingKpiDrawer';
import { computeBriefingKpiTotals, type BriefingKpiKind } from './briefingKpi';
import { digestPriorityWord } from './shared';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { WeeklyDigestTab } from './digest/WeeklyDigestTab';
import { ActionItemsTab } from './actions/ActionItemsTab';
import { AlertsHistoryTab } from './history/AlertsHistoryTab';

type TabId = 'digest' | 'actions' | 'history';

const SECTION_TABS = [
  { id: 'digest' as const, label: 'Digest' },
  { id: 'actions' as const, label: 'Approvals' },
  { id: 'history' as const, label: 'History' },
];

/**
 * Owner Agent Briefing — same chrome as Benchmarking / Coaching & Actions.
 */
export function AgentBriefing() {
  const [tab, setTab] = useState<TabId>('digest');
  const [actingId, setActingId] = useState<string | null>(null);
  const kpi = useOwnerKpiDrawer<BriefingKpiKind>();
  const qc = useQueryClient();
  const { activeId } = useOwnerActiveBranch();
  const briefingKey = [...ownerBriefingQueryKey, activeId ?? 'none'] as const;

  const briefing = useQuery({
    queryKey: briefingKey,
    queryFn: async () => {
      const res = await fetchAgentBriefing();
      if (res.error || !res.data) throw new Error(res.error || 'Briefing couldn\'t be loaded. Try again.');
      return res.data;
    },
  });

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ownerBriefingQueryKey }),
      qc.invalidateQueries({ queryKey: ownerBriefingUnreadQueryKey }),
    ]);
  };

  const digestAct = useMutation({
    mutationFn: async ({ entryId, action }: { entryId: string; action: DigestAction }) => {
      setActingId(entryId);
      const res = await actOnDigestEntry(entryId, action);
      if (res.error || !res.data) throw new Error(res.error || 'Action failed');
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(briefingKey, data);
      void qc.invalidateQueries({ queryKey: ownerBriefingUnreadQueryKey });
    },
    onSettled: () => setActingId(null),
  });

  const decide = useMutation({
    mutationFn: async ({
      actionId,
      decision,
    }: {
      actionId: string;
      decision: 'approved' | 'declined';
    }) => {
      setActingId(actionId);
      const res = await decideActionItem(actionId, decision);
      if (res.error || !res.data) throw new Error(res.error || 'Decision failed');
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(briefingKey, data);
      void invalidate();
    },
    onSettled: () => setActingId(null),
  });

  const bulk = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await bulkApproveActions(ids);
      if (res.error || !res.data) throw new Error(res.error || 'Bulk approve failed');
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(briefingKey, data);
      void invalidate();
    },
  });

  if ((briefing.isPending || briefing.isFetching) && !briefing.data) {
    return (
      <OwnerPageLoadingShell
        eyebrow="Executive Suite"
        title="Briefing"
        subtitle="Loading weekly flags…"
        kpiCount={3}
      />
    );
  }

  if (briefing.error) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Briefing couldn&apos;t be loaded. Try again.
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(briefing.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!briefing.data) {
    return (
      <OwnerPageLoadingShell
        eyebrow="Executive Suite"
        title="Briefing"
        subtitle="Loading weekly flags…"
        kpiCount={3}
      />
    );
  }

  const data = briefing.data;
  const kpiTotals = computeBriefingKpiTotals(data);
  const openKpi = (kind: BriefingKpiKind) => {
    kpi.toggle(kind);
  };

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Briefing"
        subtitle={`Weekly flags and approvals for ${data.group_name}.`}
      />

      <ViewMotion>
      <OwnerPageStack
        tabBarClassName="border-0"
        kpis={
        <PeopleKpiRow
          singleRow
          metrics={[
            {
              title: 'Unread',
              value: String(kpiTotals.unread),
              caption:
                kpiTotals.unread === 0
                  ? 'Digest clear'
                  : [
                      kpiTotals.maxUnreadSeverity != null
                        ? `Highest: ${digestPriorityWord(kpiTotals.maxUnreadSeverity)}`
                        : null,
                      kpiTotals.storesFlagged > 0
                        ? `${kpiTotals.storesFlagged} store${kpiTotals.storesFlagged === 1 ? '' : 's'}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'In digest',
              icon: Mail,
              iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
              onClick: () => openKpi('unread'),
              selected: kpi.kind === 'unread',
            },
            {
              title: 'High priority',
              value: String(kpiTotals.urgent),
              caption:
                kpiTotals.urgent > 0
                  ? 'Critical and high flags'
                  : kpiTotals.stillOpen > 0
                    ? `${kpiTotals.stillOpen} alert${kpiTotals.stillOpen === 1 ? '' : 's'} still open`
                    : 'None high priority',
              icon: Flame,
              iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
              onClick: () => openKpi('urgent'),
              selected: kpi.kind === 'urgent',
            },
            {
              title: 'Pending',
              value: String(kpiTotals.pending),
              caption:
                kpiTotals.pending === 0
                  ? 'Queue clear'
                  : [
                      kpiTotals.pendingDna > 0 ? `${kpiTotals.pendingDna} DNA` : null,
                      kpiTotals.pendingModules > 0 ? `${kpiTotals.pendingModules} modules` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Needs decision',
              icon: ClipboardCheck,
              iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
              onClick: () => openKpi('pending'),
              selected: kpi.kind === 'pending',
            },
            {
              title: '14d closure',
              value: `${kpiTotals.resolvedRate}%`,
              caption: `Avg ${kpiTotals.avgDaysToClose}d · ${kpiTotals.recurrenceRate}% recur`,
              icon: CheckCircle2,
              iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
              onClick: () => openKpi('resolved'),
              selected: kpi.kind === 'resolved',
            },
          ]}
        />
        }
        tabs={
        <PageSectionTabBar
            tabs={SECTION_TABS}
            active={tab}
            onChange={setTab}
            ariaLabel="Briefing sections"
            className="overflow-x-auto"
          />
        }
      >
        {tab === 'digest' ? (
          <WeeklyDigestTab
            entries={data.digest.entries}
            stores={data.stores}
            unreadCount={data.digest.unread_count}
            positiveHighlight={data.digest.positive_highlight}
            actingId={actingId}
            onAct={(entryId, action) => digestAct.mutate({ entryId, action })}
          />
        ) : null}
        {tab === 'actions' ? (
          <ActionItemsTab
            pending={data.actions.pending}
            recentlyDecided={data.actions.recently_decided}
            stores={data.stores}
            actingId={actingId}
            onDecide={(actionId, decision) => decide.mutate({ actionId, decision })}
            onBulkApprove={(ids) => bulk.mutate(ids)}
          />
        ) : null}
        {tab === 'history' ? (
          <AlertsHistoryTab
            summary={data.alerts_history.summary}
            records={data.alerts_history.records}
            stores={data.stores}
          />
        ) : null}
      </OwnerPageStack>
      </ViewMotion>
      <BriefingKpiDrawer
        kind={kpi.kind}
        data={data}
        onClose={kpi.clear}
      />
    </div>
  );
}
