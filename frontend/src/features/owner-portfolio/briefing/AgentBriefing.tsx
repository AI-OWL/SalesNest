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
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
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
  const kpi = useOwnerKpiDrawer<'unread' | 'pending' | 'resolved'>();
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

  if (briefing.isLoading && !briefing.data) return null;

  if (briefing.error) {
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

  if (!briefing.data) return null;

  const data = briefing.data;
  const resolvedRate = data.alerts_history.summary.resolution_rate_within_window;
  const storesFlagged = new Set(
    data.digest.entries.filter((e) => !e.is_snoozed).map((e) => e.store_id),
  ).size;
  const openKpi = (kind: 'unread' | 'pending' | 'resolved', nextTab: TabId) => {
    if (kpi.kind !== kind) setTab(nextTab);
    kpi.toggle(kind);
  };
  const drawerItems =
    kpi.kind === 'unread'
      ? data.digest.entries
          .filter((e) => e.read_status === 'unread' && !e.is_snoozed)
          .map((e) => ({
            id: e.id,
            title: e.headline,
            detail: `${e.store_name} · ${e.detail_line}`,
          }))
      : kpi.kind === 'pending'
        ? data.actions.pending.map((a) => ({
            id: a.id,
            title: a.headline,
            detail: `${a.store_name} · ${a.reason_line}`,
          }))
        : data.alerts_history.records
            .filter((r) => r.outcome === 'resolved')
            .map((r) => ({
              id: r.id,
              title: r.detail?.headline || r.alert_type,
              detail: r.store_name ?? r.store_id,
              trailing: `${r.days_open}d`,
            }));

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Agent Briefing"
        subtitle={`Flags and approvals for ${data.group_name}.`}
      />

      <OwnerPageStack
        kpis={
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
              valueClassName: data.unread_count > 0 ? 'text-[color:var(--blue)]' : undefined,
              onClick: () => openKpi('unread', 'digest'),
              selected: kpi.kind === 'unread',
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
              valueClassName:
                data.pending_approvals_count > 0 ? 'text-[color:var(--a)]' : undefined,
              onClick: () => openKpi('pending', 'actions'),
              selected: kpi.kind === 'pending',
            },
            {
              title: 'Resolved in 14d',
              value: `${resolvedRate}%`,
              caption:
                data.alerts_history.summary.recurrence_headline ||
                `${data.alerts_history.summary.recurrence_rate}% recurrence`,
              icon: CheckCircle2,
              iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
              onClick: () => openKpi('resolved', 'history'),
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
            ariaLabel="Agent Briefing sections"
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
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        title={
          kpi.kind === 'unread'
            ? 'Unread digest'
            : kpi.kind === 'pending'
              ? 'Pending approvals'
              : 'Resolved in 14 days'
        }
        subtitle={
          kpi.kind === 'unread'
            ? 'Open flags still waiting to be reviewed.'
            : kpi.kind === 'pending'
              ? 'DNA and module requests in your queue.'
              : 'Alerts closed in the current window.'
        }
        items={drawerItems}
      />
    </div>
  );
}
