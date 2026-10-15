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
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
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

  if ((briefing.isPending || briefing.isFetching) && !briefing.data) return <OwnerPageLoading />;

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

  if (!briefing.data) return <OwnerPageLoading />;

  const data = briefing.data;
  const resolvedRate = data.alerts_history.summary.resolution_rate_within_window;
  const storesFlagged = new Set(
    data.digest.entries.filter((e) => !e.is_snoozed).map((e) => e.store_id),
  ).size;
  const openKpi = (kind: 'unread' | 'pending' | 'resolved', nextTab: TabId) => {
    if (kpi.kind !== kind) setTab(nextTab);
    kpi.toggle(kind);
  };
  const unreadEntries = data.digest.entries.filter(
    (e) => e.read_status === 'unread' && !e.is_snoozed,
  );
  const topicLabel = (cat: string) =>
    cat === 'people' ? 'People' : cat === 'training' ? 'Training' : cat === 'turnover' ? 'Turnover' : cat;
  const unreadGroups = ['people', 'training', 'turnover'].map((cat) => {
    const rows = unreadEntries.filter((e) => e.topic_category === cat);
    return {
      title: topicLabel(cat),
      count: rows.length,
      items: rows
        .slice()
        .sort((a, b) => b.severity - a.severity)
        .map((e) => ({
          id: e.id,
          title: e.headline,
          detail: `${e.store_name} · ${e.detail_line}`,
          trailing: `Sev ${e.severity}`,
        })),
    };
  });
  const resolvedRows = data.alerts_history.records
    .filter((r) => r.outcome === 'resolved')
    .slice()
    .sort((a, b) => b.days_open - a.days_open)
    .slice(0, 12);

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Briefing"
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
              onClick: () => openKpi('pending', 'actions'),
              selected: kpi.kind === 'pending',
            },
            {
              title: 'Resolved in 14 days',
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
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        value={
          kpi.kind === 'unread'
            ? String(data.unread_count)
            : kpi.kind === 'pending'
              ? String(data.pending_approvals_count)
              : kpi.kind === 'resolved'
                ? `${resolvedRate}%`
                : undefined
        }
        title={
          kpi.kind === 'unread'
            ? 'Unread digest flags'
            : kpi.kind === 'pending'
              ? 'Waiting on your decision'
              : 'Closed in the last 14 days'
        }
        subtitle={data.group_name}
        why={
          kpi.kind === 'unread'
            ? 'Unread flags are still sitting in Weekly Digest. Severity is the Hatch ranking — higher means a store is asking for an owner decision, not just a FYI.'
            : kpi.kind === 'pending'
              ? 'DNA updates and module pushes do not go live until you approve or decline. Pending items block training from matching what the store actually sells.'
              : 'Resolution rate is closed alerts in this 14-day window. Recurrence means the same store came back — those need a different coaching move, not another dismiss.'
        }
        stats={
          kpi.kind === 'unread'
            ? [
                { label: 'Unread', value: String(unreadEntries.length) },
                { label: 'Stores', value: String(storesFlagged) },
                {
                  label: 'Highest sev',
                  value: unreadEntries.length
                    ? String(Math.max(...unreadEntries.map((e) => e.severity)))
                    : '0',
                },
              ]
            : kpi.kind === 'pending'
              ? [
                  { label: 'Pending', value: String(data.actions.pending.length) },
                  {
                    label: 'DNA',
                    value: String(
                      data.actions.pending.filter((a) => a.request_type === 'dna_update').length,
                    ),
                  },
                  {
                    label: 'Modules',
                    value: String(
                      data.actions.pending.filter((a) => a.request_type === 'module_push').length,
                    ),
                  },
                ]
              : [
                  { label: 'Resolved', value: `${resolvedRate}%` },
                  {
                    label: 'Avg days',
                    value: String(data.alerts_history.summary.avg_days_to_resolution),
                  },
                  {
                    label: 'Recurrence',
                    value: `${data.alerts_history.summary.recurrence_rate}%`,
                  },
                ]
        }
        groups={kpi.kind === 'unread' ? unreadGroups : undefined}
        items={
          kpi.kind === 'pending'
            ? data.actions.pending.map((a) => ({
                id: a.id,
                title: a.headline,
                detail: `${a.store_name} · ${a.reason_line}`,
                trailing: String(a.request_type).replace('_', ' '),
              }))
            : kpi.kind === 'resolved'
              ? resolvedRows.map((r) => ({
                  id: r.id,
                  title: r.detail?.headline || r.alert_type,
                  detail: r.store_name ?? r.store_id,
                  trailing: `${r.days_open}d open`,
                }))
              : undefined
        }
        empty={
          kpi.kind === 'unread'
            ? 'Digest is clear. Nothing unread is waiting on you.'
            : kpi.kind === 'pending'
              ? 'Approval queue is clear. Stores are not blocked on DNA or module pushes.'
              : 'No resolved alerts in this window yet.'
        }
        footer={
          kpi.kind === 'unread'
            ? 'Next: open Weekly Digest and act on the highest-severity store first.'
            : kpi.kind === 'pending'
              ? 'Next: approve or decline on Action Items so training can ship.'
              : data.alerts_history.summary.recurrence_headline ||
                'Next: if recurrence is high, send the store back to Coaching instead of closing the same alert again.'
        }
      />
    </div>
  );
}
