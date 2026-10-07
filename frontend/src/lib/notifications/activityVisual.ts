import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  BarChart2,
  Bell,
  Check,
  Flame,
  Info,
  Package,
  Search,
  Shield,
  Trophy,
  User,
} from 'lucide-react';
import type { ActivityNoticeTone } from '@/components/ui/activity-notice-card';

export function notificationActivityVisual(type: string): {
  tone: ActivityNoticeTone;
  icon: LucideIcon;
} {
  switch (type) {
    case 'achievement':
    case 'badge':
    case 'points':
    case 'xp_milestone':
    case 'perfect_call':
    case 'certification_passed':
      return { tone: 'green', icon: Trophy };
    case 'streak':
    case 'streak_milestone':
      return { tone: 'amber', icon: Flame };
    case 'call_completed':
    case 'module_completed_rep':
    case 'module_completed':
    case 'coaching_course_ready':
    case 'module_generation_ready':
      return { tone: 'green', icon: Check };
    case 'team':
    case 'invite_accepted':
    case 'invite_received':
    case 'manager_feedback':
    case 'persona_ready':
    case 'workspace_rep_gap':
      return { tone: 'blue', icon: User };
    case 'call_score_ready':
    case 'leaderboard':
    case 'team_milestone':
      return { tone: 'violet', icon: BarChart2 };
    case 'research':
      return { tone: 'violet', icon: Search };
    case 'module_assigned':
    case 'update':
      return { tone: 'violet', icon: Package };
    case 'streak_risk':
    case 'coaching_alert':
    case 'invite_expired':
    case 'owner_portfolio_alert':
    case 'crm_sync_unhealthy':
    case 'rep_stalled':
    case 'dna_gaps':
    case 'certification_failed':
      return { tone: 'amber', icon: AlertTriangle };
    case 'security':
    case 'billing_seats':
      return { tone: 'red', icon: Shield };
    case 'recognition.received':
    case 'drop.published':
    case 'drop.tagged':
    case 'reply.on_your_drop':
    case 'flock.like':
    case 'flock.comment':
    case 'flock.reply':
    case 'flock.share':
    case 'flock.mention':
    case 'flock.follow':
      return { tone: 'green', icon: Trophy };
    case 'drop.flagged_needs_review':
    case 'company_info.field_flagged':
    case 'drop.rejected':
      return { tone: 'amber', icon: AlertTriangle };
    case 'system':
    case 'owner_weekly_digest':
    case 'owner_announcement':
    case 'owner_nudge':
    case 'call_insight_pending':
      return { tone: 'blue', icon: Info };
    default:
      return { tone: 'blue', icon: Bell };
  }
}

export function severityActivityVisual(severity: string): {
  tone: ActivityNoticeTone;
  icon: LucideIcon;
} {
  const value = severity.toLowerCase();
  if (value === 'p0' || value === 'critical' || value === 'error' || value === 'urgent') {
    return { tone: 'red', icon: Shield };
  }
  if (value === 'p1' || value === 'warn' || value === 'warning' || value === 'high') {
    return { tone: 'amber', icon: AlertTriangle };
  }
  if (value === 'success') return { tone: 'green', icon: Check };
  return { tone: 'blue', icon: Activity };
}
