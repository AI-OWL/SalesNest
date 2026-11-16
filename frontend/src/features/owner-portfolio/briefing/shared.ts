import type { LucideIcon } from 'lucide-react';
import {
  ClipboardCheck,
  Dna,
  GraduationCap,
  Send,
  UserMinus,
  Users,
} from 'lucide-react';
import type { AnalyticsTone } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { OWNER_TABLE_PAGINATION_CLASS } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import type { TopicCategory } from './api';

/** Align “Showing X to Y” with table/card content inset. */
export const BRIEFING_PAGINATION_CLASS = cn(
  OWNER_TABLE_PAGINATION_CLASS,
  'border-t border-[color:var(--line2)] px-4 pb-3 pt-3 sm:px-5',
);

export const TOPIC_META: Record<
  TopicCategory,
  { label: string; icon: LucideIcon; iconShell: string; tone: AnalyticsTone }
> = {
  people: {
    label: 'People',
    icon: Users,
    iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
    tone: 'info',
  },
  training: {
    label: 'Training',
    icon: GraduationCap,
    iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
    tone: 'info',
  },
  turnover: {
    label: 'Turnover',
    icon: UserMinus,
    iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
    tone: 'amber',
  },
};

export function topicMeta(topic: string) {
  const key = topic as TopicCategory;
  return TOPIC_META[key] ?? TOPIC_META.people;
}

/** Digest flag priority 1 (low) through 5 (critical). Plain labels for owners. */
export function digestPriorityWord(level: number): string {
  if (level >= 5) return 'Critical';
  if (level >= 4) return 'High';
  if (level >= 3) return 'Medium';
  return 'Low';
}

export function digestPriorityChip(level: number): string {
  return digestPriorityWord(level);
}

/** Unread flags at or above this level count as “urgent”. */
export const DIGEST_URGENT_PRIORITY = 4;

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
  if (format === 'pct') return `${value.toFixed(value % 1 === 0 ? 0 : 1)}%`;
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);
}

export const REQUEST_TYPE_LABEL: Record<string, string> = {
  dna_update: 'DNA Update',
  module_push: 'Module Push',
  other: 'Other',
};

export const REQUEST_TYPE_META: Record<
  string,
  { label: string; icon: LucideIcon; iconShell: string; tone: AnalyticsTone }
> = {
  dna_update: {
    label: 'DNA Update',
    icon: Dna,
    iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
    tone: 'info',
  },
  module_push: {
    label: 'Module Push',
    icon: Send,
    iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
    tone: 'info',
  },
  other: {
    label: 'Other',
    icon: ClipboardCheck,
    iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
    tone: 'amber',
  },
};

export function requestTypeMeta(type: string) {
  return REQUEST_TYPE_META[type] ?? REQUEST_TYPE_META.other;
}

export const BTN_PRIMARY =
  'rounded-full bg-[color:var(--blue)] px-3.5 text-white hover:bg-[color:var(--blue-h)] hover:text-white';
export const BTN_OUTLINE =
  'rounded-full border-[color:var(--line2)] bg-transparent text-[color:var(--t1)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]';
export const BTN_GHOST = 'rounded-full text-[color:var(--t2)] hover:text-[color:var(--t1)]';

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

export const BRIEFING_CHIP =
  'inline-flex h-8 items-center rounded-full px-3 text-sn-sm font-medium transition-colors';

export const BRIEFING_CHIP_ON =
  'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]';

export const BRIEFING_CHIP_OFF =
  'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]';

export const BRIEFING_ROW =
  'group relative border-b border-[color:var(--line2)] px-4 py-4 transition-colors last:border-b-0 sm:px-5 sm:py-[1.125rem] hover:bg-[color:var(--s2)]/25';
