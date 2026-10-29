import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart2,
  Bell,
  Check,
  CreditCard,
  Flame,
  Info,
  ListChecks,
  Package,
  Phone,
  Shield,
  Trophy,
  User,
} from 'lucide-react';
import {
  formatActivityAgo,
  type ActivityNoticeTone,
} from '@/components/ui/activity-notice-card';
import { notificationActivityVisual } from '@/lib/notifications/activityVisual';

export type ActivityTimelineSource = {
  id: string;
  type: string;
  title: string;
  body?: string | null;
  created_at: string;
  action_url?: string | null;
  is_read?: boolean;
  /** Optional avatar URL when the backend includes one. */
  avatar_url?: string | null;
  actor_name?: string | null;
};

export type ActivityTimelineEvent = {
  id: string;
  actor: string;
  initials: string;
  avatar: string;
  action: string;
  target: string;
  time: string;
  href?: string;
  unread?: boolean;
  icon: LucideIcon;
  /** Color token for the leading icon chip (matches empty-state / notice tones). */
  tone: ActivityNoticeTone;
  createdAtMs: number;
  createdAtIso: string;
};

export type ActivityTimelineGroup = {
  label: string;
  events: ActivityTimelineEvent[];
};

function initialsFrom(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SN';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

/** Category label for the left “actor” chip — billing, reps, calls, etc. */
export function activityCategoryLabel(type: string): string {
  const t = (type || '').toLowerCase();
  if (t.includes('work_board')) return 'Work Board';
  if (t.includes('billing') || t.includes('seat') || t.includes('invoice')) return 'Billing';
  if (t.includes('call') || t.includes('voice') || t.includes('practice')) return 'Calls';
  if (
    t.includes('invite') ||
    t.includes('team') ||
    t.includes('rep_') ||
    t.includes('manager') ||
    t.includes('persona')
  ) {
    return 'Team';
  }
  if (
    t.includes('score') ||
    t.includes('leaderboard') ||
    t.includes('analytics') ||
    t.includes('performance') ||
    t.includes('milestone')
  ) {
    return 'Performance';
  }
  if (t.includes('coaching') || t.includes('module') || t.includes('certification') || t.includes('course')) {
    return 'Training';
  }
  if (t.includes('flock') || t.includes('drop') || t.includes('recognition')) return 'Flock';
  if (t.includes('crm') || t.includes('dna') || t.includes('research')) return 'Company';
  if (t.includes('security')) return 'Security';
  if (t.includes('owner') || t.includes('portfolio')) return 'Portfolio';
  if (t.includes('streak') || t.includes('achievement') || t.includes('badge') || t.includes('xp')) {
    return 'Wins';
  }
  if (t.includes('system') || t.includes('update')) return 'System';
  return 'Alert';
}

function actionVerb(type: string): string {
  const t = (type || '').toLowerCase();
  if (t.includes('invite_accepted') || t.includes('joined')) return 'joined';
  if (t.includes('invite')) return 'invited';
  if (t.includes('completed') || t.includes('passed')) return 'completed';
  if (t.includes('failed') || t.includes('expired')) return 'flagged';
  if (t.includes('assigned')) return 'assigned';
  if (t.includes('billing') || t.includes('seat')) return 'updated';
  if (t.includes('call_score') || t.includes('score_ready')) return 'scored';
  if (t.includes('coaching') || t.includes('alert') || t.includes('risk') || t.includes('stalled')) {
    return 'needs attention on';
  }
  if (t.includes('released') || t.includes('ready')) return 'ready';
  if (t.includes('flock') || t.includes('drop') || t.includes('recognition')) return 'shared';
  return '·';
}

/** Needs-attention style signals — checked first so they never get swallowed by a broader category match (e.g. "rep_stalled" vs "rep_"). */
const WARNING_TYPE_MATCH = /stalled|risk|inactive|lost|overdue|expired|unhealthy|flagged|failed|gap/;

function pickIcon(type: string): LucideIcon {
  const t = (type || '').toLowerCase();
  if (t.includes('work_board')) return ListChecks;
  if (WARNING_TYPE_MATCH.test(t)) return AlertTriangle;
  if (t.includes('billing') || t.includes('seat')) return CreditCard;
  if (t.includes('call') || t.includes('voice') || t.includes('practice')) return Phone;
  if (t.includes('security')) return Shield;
  const visual = notificationActivityVisual(type);
  return visual.icon;
}

function pickTone(type: string): ActivityNoticeTone {
  const t = (type || '').toLowerCase();
  if (t.includes('work_board')) return t.includes('unassigned_alert') ? 'amber' : 'blue';
  if (WARNING_TYPE_MATCH.test(t)) return 'amber';
  if (t.includes('billing') || t.includes('seat')) return 'amber';
  if (t.includes('call') || t.includes('voice') || t.includes('practice')) return 'green';
  if (t.includes('security')) return 'red';
  if (t.includes('invite') || t.includes('team') || t.includes('rep_')) return 'violet';
  if (t.includes('coaching') || t.includes('module') || t.includes('course')) return 'blue';
  if (t.includes('score') || t.includes('leaderboard') || t.includes('performance')) return 'violet';
  return notificationActivityVisual(type).tone;
}

function dayBucket(iso: string): 'today' | 'yesterday' | 'earlier' {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return 'earlier';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startYesterday = new Date(startToday);
  startYesterday.setDate(startYesterday.getDate() - 1);
  if (d >= startToday) return 'today';
  if (d >= startYesterday) return 'yesterday';
  return 'earlier';
}

function groupLabel(bucket: 'today' | 'yesterday' | 'earlier', iso: string): string {
  if (bucket === 'today') return 'Today';
  if (bucket === 'yesterday') return 'Yesterday';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Map a backend notification / alert into a timeline event.
 * Prefer a named actor when present; otherwise use the alert category (Billing, Team, …).
 */
export function mapNotificationToTimelineEvent(
  item: ActivityTimelineSource,
  href?: string | null,
): ActivityTimelineEvent {
  const category = activityCategoryLabel(item.type);
  const namedActor = (item.actor_name || '').trim();
  const actor = namedActor || category;
  // Without a named actor, skip verbs so we don't duplicate words already in the title
  // (e.g. "Team joined Alex joined your workspace").
  const action = namedActor ? actionVerb(item.type) : '·';
  const target = (item.title || item.body || 'Update').trim();
  const time = formatActivityAgo(item.created_at) ?? '';
  const createdAtMs = new Date(item.created_at).getTime();

  return {
    id: item.id,
    actor,
    initials: initialsFrom(actor),
    avatar: (item.avatar_url || '').trim(),
    action,
    target,
    time,
    href: href || item.action_url || undefined,
    unread: item.is_read === false,
    icon: pickIcon(item.type),
    tone: pickTone(item.type),
    createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : 0,
    createdAtIso: item.created_at,
  };
}

export function groupTimelineEvents(events: ActivityTimelineEvent[]): ActivityTimelineGroup[] {
  const sorted = [...events].sort((a, b) => b.createdAtMs - a.createdAtMs);
  const groups = new Map<string, ActivityTimelineEvent[]>();
  const order: string[] = [];

  for (const event of sorted) {
    const iso = event.createdAtIso;
    const label = groupLabel(dayBucket(iso), iso);
    if (!groups.has(label)) {
      groups.set(label, []);
      order.push(label);
    }
    groups.get(label)!.push(event);
  }

  return order.map((label) => ({ label, events: groups.get(label)! }));
}

/** Fallback icons kept for tree-shaking clarity / demos. */
export const ACTIVITY_TIMELINE_FALLBACK_ICONS = {
  Bell,
  Check,
  Trophy,
  User,
  Flame,
  AlertTriangle,
  BarChart2,
  Package,
  Info,
  CreditCard,
  Phone,
  Shield,
} as const;
