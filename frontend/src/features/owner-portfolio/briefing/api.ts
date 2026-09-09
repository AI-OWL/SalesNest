import { api } from '@/lib/api/authFetch';

export type TopicCategory = 'people' | 'revenue' | 'training' | 'turnover';
export type ReadStatus = 'unread' | 'read';
export type RequestType = 'dna_update' | 'module_push' | 'budget_suggestion' | 'other';
export type ActionStatus = 'pending' | 'approved' | 'declined' | 'auto_expired';
export type OwnerActionTaken =
  | 'messaged_manager'
  | 'approved_update'
  | 'snoozed'
  | 'dismissed'
  | 'marked_reviewed'
  | 'no_action';
export type AlertOutcome = 'resolved' | 'still_open' | 'expired_no_action' | 'recurred';
export type DigestAction =
  | 'mark_read'
  | 'snooze'
  | 'mark_reviewed'
  | 'dismiss'
  | 'primary';

export type SupportingMetric = {
  type: 'number' | 'sparkline' | 'percentage' | string;
  label: string;
  value: number;
  format: 'int' | 'pct' | 'usd' | string;
  sparkline?: number[] | null;
};

export type SuggestedAction = {
  label: string;
  action_type: string;
};

export type BriefingEntry = {
  id: string;
  store_id: string;
  store_name: string;
  topic_category: TopicCategory | string;
  severity: number;
  headline: string;
  detail_line: string;
  supporting_metric: SupportingMetric;
  trigger_explanation: string;
  timestamp: string;
  read_status: ReadStatus | string;
  snooze_until?: string | null;
  is_snoozed?: boolean;
  owner_action?: string | null;
  suggested_actions: SuggestedAction[];
  source_object_ref: Record<string, unknown>;
  alert_type?: string | null;
};

export type DigestGroup = {
  label: string;
  entries: BriefingEntry[];
};

export type PositiveHighlight = {
  store_name: string;
  text: string;
};

export type ImpactEstimate = {
  metric: string;
  projected_value: number;
  timeframe: string;
  label: string;
};

export type ActionItem = {
  id: string;
  store_id: string;
  store_name: string;
  request_type: RequestType | string;
  headline: string;
  reason_line: string;
  diff?: { before: string; after: string } | null;
  preview_data: Record<string, unknown>;
  impact_estimate?: ImpactEstimate | null;
  status: ActionStatus | string;
  expires_at?: string | null;
  is_bulk_approvable: boolean;
  impact_score?: number;
  decided_by?: string | null;
  decided_at?: string | null;
  outcome_after_decision?: string | null;
  alert_type?: string | null;
};

export type AlertTimelinePoint = {
  stage: string;
  date: string;
  label: string;
};

export type AlertHistoryRecord = {
  id: string;
  date: string;
  store_id: string;
  store_name?: string | null;
  alert_type: string;
  owner_action_taken: OwnerActionTaken | string;
  outcome: AlertOutcome | string;
  days_open: number;
  resolved_at?: string | null;
  recurred_from_id?: string | null;
  timeline: AlertTimelinePoint[];
  detail?: {
    headline?: string | null;
    detail_line?: string | null;
    trigger_explanation?: string | null;
    supporting_metric?: SupportingMetric | null;
    source_object_ref?: Record<string, unknown> | null;
    impact_estimate?: ImpactEstimate | null;
  } | null;
};

export type AlertsHistorySummary = {
  resolution_rate_within_window: number;
  avg_days_to_resolution: number;
  recurrence_rate: number;
  resolved_count: number;
  total_count: number;
  within_days: number;
  headline: string;
  recurrence_headline: string;
};

export type BriefingStore = {
  id: string;
  name: string;
  brand?: string | null;
  region?: string | null;
  city?: string | null;
};

export type AgentBriefing = {
  group_name: string;
  as_of: string;
  unread_count: number;
  pending_approvals_count: number;
  stores: BriefingStore[];
  digest: {
    unread_count: number;
    entries: BriefingEntry[];
    groups: DigestGroup[];
    positive_highlight?: PositiveHighlight | null;
  };
  actions: {
    pending: ActionItem[];
    recently_decided: ActionItem[];
  };
  alerts_history: {
    summary: AlertsHistorySummary;
    records: AlertHistoryRecord[];
  };
  bulk_approved_count?: number | null;
};

export type BriefingUnread = {
  count: number;
  pending_approvals: number;
};

export const ownerBriefingQueryKey = ['owner-briefing'] as const;
export const ownerBriefingUnreadQueryKey = ['owner-briefing', 'unread-count'] as const;

export async function fetchAgentBriefing() {
  return api.get<AgentBriefing>('/api/owner/briefing');
}

export async function fetchBriefingUnreadCount() {
  return api.get<BriefingUnread>('/api/owner/briefing/unread-count');
}

export async function actOnDigestEntry(entryId: string, action: DigestAction, note?: string) {
  return api.post<AgentBriefing>(`/api/owner/briefing/entries/${entryId}/act`, {
    action,
    note,
  });
}

export async function decideActionItem(
  actionId: string,
  decision: 'approved' | 'declined',
  note?: string,
) {
  return api.post<AgentBriefing>(`/api/owner/briefing/actions/${actionId}/decide`, {
    decision,
    note,
  });
}

export async function bulkApproveActions(actionIds: string[]) {
  return api.post<AgentBriefing>('/api/owner/briefing/actions/bulk-approve', {
    action_ids: actionIds,
  });
}
