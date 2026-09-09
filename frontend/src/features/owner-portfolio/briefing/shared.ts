import type { TopicCategory } from './api';

export const TOPIC_META: Record<
  TopicCategory,
  { label: string; chip: string; iconBg: string; iconFg: string }
> = {
  people: {
    label: 'People',
    chip: 'border-[color:var(--blue)]/30 bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
    iconBg: 'bg-[color:var(--blue)]/12',
    iconFg: 'text-[color:var(--blue)]',
  },
  revenue: {
    label: 'Revenue',
    chip: 'border-[color:var(--g)]/30 bg-[color:var(--g)]/10 text-[color:var(--g)]',
    iconBg: 'bg-[color:var(--g)]/12',
    iconFg: 'text-[color:var(--g)]',
  },
  training: {
    label: 'Training',
    chip: 'border-violet-400/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    iconBg: 'bg-violet-500/12',
    iconFg: 'text-violet-700 dark:text-violet-300',
  },
  turnover: {
    label: 'Turnover',
    chip: 'border-[color:var(--a)]/30 bg-[color:var(--a)]/10 text-[color:var(--a)]',
    iconBg: 'bg-[color:var(--a)]/12',
    iconFg: 'text-[color:var(--a)]',
  },
};

export function topicMeta(topic: string) {
  const key = topic as TopicCategory;
  return TOPIC_META[key] ?? TOPIC_META.people;
}

export function formatRelativeTime(iso: string, now = new Date()): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMs = now.getTime() - ts;
  const mins = Math.round(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return '1 day ago';
  if (days < 14) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatExactDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatMetricValue(value: number, format: string): string {
  if (format === 'usd') {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value);
  }
  if (format === 'pct') return `${value.toFixed(value % 1 === 0 ? 0 : 1)}%`;
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);
}

export const REQUEST_TYPE_LABEL: Record<string, string> = {
  dna_update: 'DNA Update',
  module_push: 'Module Push',
  budget_suggestion: 'Budget Suggestion',
  other: 'Other',
};

export const OWNER_ACTION_LABEL: Record<string, string> = {
  messaged_manager: 'Messaged Manager',
  approved_update: 'Approved Update',
  snoozed: 'Snoozed',
  dismissed: 'Dismissed',
  marked_reviewed: 'Marked Reviewed',
  no_action: 'No Action',
};

export const OUTCOME_LABEL: Record<string, string> = {
  resolved: 'Resolved',
  still_open: 'Still open',
  expired_no_action: 'Expired without action',
  recurred: 'Recurred',
};
