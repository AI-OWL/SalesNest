import type { AgentBriefing, BriefingEntry, ActionItem, AlertHistoryRecord } from './api';
import type { OwnerKpiGroup, OwnerKpiListItem } from '@/features/owner-portfolio/ownerKpiTypes';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import {
  DIGEST_URGENT_PRIORITY,
  digestPriorityChip,
  digestPriorityWord,
  REQUEST_TYPE_META,
  TOPIC_META,
} from './shared';

export type BriefingKpiKind = 'unread' | 'urgent' | 'pending' | 'resolved';

export type BriefingKpiTotals = {
  unread: number;
  urgent: number;
  pending: number;
  pendingDna: number;
  pendingModules: number;
  resolvedRate: number;
  recurrenceRate: number;
  avgDaysToClose: number;
  storesFlagged: number;
  maxUnreadSeverity: number | null;
  stillOpen: number;
};

export function computeBriefingKpiTotals(data: AgentBriefing): BriefingKpiTotals {
  const summary = data.alerts_history.summary;
  const unreadEntries = data.digest.entries.filter(
    (e) => e.read_status === 'unread' && !e.is_snoozed,
  );
  const urgentEntries = unreadEntries.filter((e) => e.severity >= DIGEST_URGENT_PRIORITY);
  const stillOpen = data.alerts_history.records.filter((r) => r.outcome === 'still_open').length;
  const pending = data.actions.pending;

  return {
    unread: data.unread_count,
    urgent: urgentEntries.length,
    pending: data.pending_approvals_count,
    pendingDna: pending.filter((a) => a.request_type === 'dna_update').length,
    pendingModules: pending.filter((a) => a.request_type === 'module_push').length,
    resolvedRate: summary.resolution_rate_within_window,
    recurrenceRate: summary.recurrence_rate,
    avgDaysToClose: summary.avg_days_to_resolution,
    storesFlagged: new Set(unreadEntries.map((e) => e.store_id)).size,
    maxUnreadSeverity:
      unreadEntries.length > 0 ? Math.max(...unreadEntries.map((e) => e.severity)) : null,
    stillOpen,
  };
}

function digestEntries(data: AgentBriefing) {
  return {
    unread: data.digest.entries.filter((e) => e.read_status === 'unread' && !e.is_snoozed),
    urgent: data.digest.entries.filter(
      (e) =>
        e.read_status === 'unread' &&
        !e.is_snoozed &&
        e.severity >= DIGEST_URGENT_PRIORITY,
    ),
  };
}

function topicLabel(cat: string): string {
  const key = cat as keyof typeof TOPIC_META;
  return TOPIC_META[key]?.label ?? cat;
}

function digestToItem(e: BriefingEntry): OwnerKpiListItem {
  const topic = topicLabel(e.topic_category);
  const chips = [
    digestPriorityChip(e.severity),
    topic,
    shortOwnerCopy(e.store_name, 20),
  ].filter(Boolean);
  return {
    id: e.id,
    title: e.headline,
    detail: shortOwnerCopy(e.detail_line, 56),
    chips: chips.slice(0, 4),
    trailing: e.read_status === 'unread' ? 'Unread' : 'Read',
  };
}

function actionToItem(a: ActionItem): OwnerKpiListItem {
  const typeLabel = REQUEST_TYPE_META[a.request_type]?.label ?? a.request_type;
  const chips = [typeLabel, a.store_name];
  if (a.impact_score != null && a.impact_score > 0) {
    chips.push(`Impact ${a.impact_score}`);
  }
  return {
    id: a.id,
    title: a.headline,
    detail: shortOwnerCopy(a.reason_line, 56),
    chips: chips.slice(0, 4),
    trailing: 'Pending',
  };
}

function resolvedToItem(r: AlertHistoryRecord): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.detail?.headline || r.alert_type,
    detail: r.store_name ?? r.store_id,
    chips: [
      `${r.days_open}d open`,
      String(r.outcome).replace(/_/g, ' '),
    ],
    trailing: 'Closed',
  };
}

export function buildBriefingKpiDrawerReport(
  kind: BriefingKpiKind,
  data: AgentBriefing,
): {
  title: string;
  value: string;
  why: string;
  listTitle: string;
  footer: string;
  empty: string;
  stats: { label: string; value: string; hint?: string }[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  wide: boolean;
} {
  const summary = data.alerts_history.summary;
  const resolvedRate = summary.resolution_rate_within_window;
  const totals = computeBriefingKpiTotals(data);
  const { unread: unreadEntries, urgent: urgentEntries } = digestEntries(data);
  const storesFlagged = totals.storesFlagged;
  const resolvedRows = data.alerts_history.records
    .filter((r) => r.outcome === 'resolved')
    .slice()
    .sort((a, b) => b.days_open - a.days_open)
    .slice(0, 12);

  switch (kind) {
    case 'unread': {
      const groups: OwnerKpiGroup[] = ['people', 'training', 'turnover']
        .map((cat) => {
          const rows = unreadEntries
            .filter((e) => e.topic_category === cat)
            .sort((a, b) => b.severity - a.severity);
          return {
            title: topicLabel(cat),
            count: rows.length,
            items: rows.map(digestToItem),
          };
        })
        .filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Unread digest',
        value: String(data.unread_count),
        why: 'Still in your digest. Tackle the most important flags first.',
        listTitle: 'Flags',
        footer: 'Open Digest and act on the top item first.',
        empty: 'Digest is clear.',
        wide: unreadEntries.length > 4,
        stats: [
          { label: 'Unread', value: String(unreadEntries.length) },
          { label: 'Stores', value: String(storesFlagged) },
          {
            label: 'Highest',
            value: unreadEntries.length
              ? digestPriorityWord(Math.max(...unreadEntries.map((e) => e.severity)))
              : '—',
          },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items:
          groups.length > 0 ? undefined : unreadEntries.map(digestToItem).slice(0, 12),
      };
    }
    case 'urgent':
      return {
        title: 'High priority',
        value: String(totals.urgent),
        why: 'High and critical flags. Handle these before the rest of the digest.',
        listTitle: 'Flags',
        footer: 'Act on these in Digest today.',
        empty: 'No urgent flags.',
        wide: urgentEntries.length > 4,
        stats: [
          { label: 'High priority', value: String(urgentEntries.length) },
          { label: 'Unread', value: String(unreadEntries.length) },
          { label: 'Stores', value: String(storesFlagged) },
        ],
        items: urgentEntries
          .slice()
          .sort((a, b) => b.severity - a.severity)
          .map(digestToItem)
          .slice(0, 12),
      };
    case 'pending':
      return {
        title: 'Pending approvals',
        value: String(data.pending_approvals_count),
        why: 'DNA and module pushes wait on you.',
        listTitle: 'Queue',
        footer: 'Approve or decline so training can ship.',
        empty: 'Approval queue is clear.',
        wide: data.actions.pending.length > 4,
        stats: [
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
        ],
        items: data.actions.pending.map(actionToItem),
      };
    case 'resolved':
      return {
        title: 'Resolved in 14 days',
        value: `${resolvedRate}%`,
        why: 'Share closed in the window. Recurrence means the same store came back.',
        listTitle: 'Recently closed',
        footer: shortOwnerCopy(
          summary.recurrence_headline || 'High recurrence? Use Coaching Actions.',
          96,
        ),
        empty: 'No closes in this window.',
        wide: resolvedRows.length > 4,
        stats: [
          { label: 'Resolved', value: `${resolvedRate}%` },
          { label: 'Avg days', value: String(summary.avg_days_to_resolution) },
          { label: 'Recurrence', value: `${summary.recurrence_rate}%` },
        ],
        items: resolvedRows.map(resolvedToItem),
      };
  }
}
