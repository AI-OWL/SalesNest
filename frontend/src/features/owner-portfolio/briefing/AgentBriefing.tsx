'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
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
  A_BODY,
  ViewMotion,
} from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { WeeklyDigestTab } from './digest/WeeklyDigestTab';
import { ActionItemsTab } from './actions/ActionItemsTab';
import { AlertsHistoryTab } from './history/AlertsHistoryTab';

type TabId = 'digest' | 'actions' | 'history';

const TABS: { id: TabId; label: string }[] = [
  { id: 'digest', label: 'Weekly Digest' },
  { id: 'actions', label: 'Action Items & Approvals' },
  { id: 'history', label: 'Alerts History' },
];

function BriefingSkeleton() {
  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className="mb-2 h-3 w-44 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="mb-6 h-8 w-64 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="h-11 animate-pulse rounded-xl bg-[color:var(--s3)]" />
      <div className="mt-4 h-24 animate-pulse rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[120px] animate-pulse rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s3)]"
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Owner Agent Briefing — actionable inbox (digest → approvals → trust ledger).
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

  if (briefing.isLoading) return <BriefingSkeleton />;

  if (briefing.error || !briefing.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <p className={A_BODY}>
          Could not load Agent Briefing. Refresh once — if it stays blank, the API is still failing.
        </p>
      </div>
    );
  }

  const data = briefing.data;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <ViewMotion>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
          Owner · Agent Briefing
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[32px]">
              What needs you
            </h1>
            <p className="mt-1 max-w-2xl text-[14px] text-[color:var(--t2)]">
              {data.group_name} — curated flags, approvals, and a trust ledger of what happened after.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] text-[color:var(--t2)]">
            <Inbox className="size-3.5 text-[color:var(--blue)]" aria-hidden />
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {data.unread_count}
            </span>
            unread
            <span className="text-[color:var(--t3)]">·</span>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {data.pending_approvals_count}
            </span>
            pending approvals
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Agent Briefing sections"
          className="mt-5 flex flex-wrap gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1"
        >
          {TABS.map((t) => {
            const badge =
              t.id === 'digest'
                ? data.unread_count
                : t.id === 'actions'
                  ? data.pending_approvals_count
                  : 0;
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
      </ViewMotion>
    </div>
  );
}
