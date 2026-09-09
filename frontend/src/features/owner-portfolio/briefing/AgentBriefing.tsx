'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, Mail } from 'lucide-react';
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
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { WeeklyDigestTab } from './digest/WeeklyDigestTab';
import { ActionItemsTab } from './actions/ActionItemsTab';
import { AlertsHistoryTab } from './history/AlertsHistoryTab';

type TabId = 'digest' | 'actions' | 'history';

const SECTION_TABS = [
  { id: 'digest' as const, label: 'Weekly Digest' },
  { id: 'actions' as const, label: 'Action Items & Approvals' },
  { id: 'history' as const, label: 'Alerts History' },
];

/**
 * Owner Agent Briefing — same chrome as Benchmarking / Coaching & Actions.
 */
export function AgentBriefing() {
  const [tab, setTab] = useState<TabId>('digest');
  const [actingId, setActingId] = useState<string | null>(null);
  const qc = useQueryClient();
  const { activeId } = useOwnerActiveBranch();
  const briefingKey = [...ownerBriefingQueryKey, activeId ?? 'none'] as const;

  const briefing = useQuery({
    queryKey: briefingKey,
    queryFn: async () => {
      const res = await fetchAgentBriefing();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load Agent Briefing');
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

  if (briefing.isLoading) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading agent briefing" variant="embedded" />
      </div>
    );
  }

  if (briefing.error || !briefing.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Agent Briefing
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(briefing.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  const data = briefing.data;
  const resolvedRate = data.alerts_history.summary.resolution_rate_within_window;
  const storesFlagged = new Set(
    data.digest.entries.filter((e) => !e.is_snoozed).map((e) => e.store_id),
  ).size;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
          Owner · Executive Suite
        </p>
        <h1 className="mt-1 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
          Agent Briefing
        </h1>
        <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
          Flags, approvals, and history for {data.group_name}.
        </p>
      </header>

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={SECTION_TABS}
          active={tab}
          onChange={setTab}
          ariaLabel="Agent Briefing sections"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-5 sm:space-y-6">
        <PeopleKpiRow
          metrics={[
            {
              title: 'Unread digest',
              value: String(data.unread_count),
              caption:
                storesFlagged > 0
                  ? `${storesFlagged} store${storesFlagged === 1 ? '' : 's'} flagged`
                  : 'Nothing open in digest',
              icon: Mail,
              iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
              onClick: () => setTab('digest'),
              selected: tab === 'digest',
              valueClassName: data.unread_count > 0 ? 'text-[color:var(--blue)]' : undefined,
            },
            {
              title: 'Pending approvals',
              value: String(data.pending_approvals_count),
              caption:
                data.pending_approvals_count > 0
                  ? 'Waiting on your decision'
                  : 'Approval queue clear',
              icon: ClipboardCheck,
              iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
              onClick: () => setTab('actions'),
              selected: tab === 'actions',
              valueClassName:
                data.pending_approvals_count > 0 ? 'text-[color:var(--a)]' : undefined,
            },
            {
              title: 'Resolved in 14d',
              value: `${resolvedRate}%`,
              caption:
                data.alerts_history.summary.recurrence_headline ||
                `${data.alerts_history.summary.recurrence_rate}% recurrence`,
              icon: CheckCircle2,
              iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
              onClick: () => setTab('history'),
              selected: tab === 'history',
            },
          ]}
        />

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
      </div>
    </div>
  );
}
