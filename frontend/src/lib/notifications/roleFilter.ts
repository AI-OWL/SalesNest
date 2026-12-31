/** Role-based notification inbox filtering — keep in sync with notification_feed.py. */

export const GAMIFICATION_NOTIFICATION_TYPES = new Set([
  'points',
  'xp_milestone',
  'streak',
  'streak_risk',
  'streak_milestone',
  'achievement',
  'badge',
]);

export const REP_PERSONAL_NOTIFICATION_TYPES = new Set([
  'call_completed',
  'call_score_ready',
  'perfect_call',
  'persona_ready',
  'research',
  'leaderboard',
  'module_assigned',
  'workspace_connect_reminder',
  'module_completed_rep',
  'certification_passed',
  'certification_failed',
  'manager_feedback',
]);

export const ADMIN_ONLY_NOTIFICATION_TYPES = new Set([
  'coaching_alert',
  'coaching_course_ready',
  'module_completed',
  'module_completed_weekly',
  'module_generation_ready',
  'workspace_rep_gap',
  'team',
  'team_milestone',
  'invite_accepted',
  'invite_expired',
  'rep_stalled',
  'dna_gaps',
  'billing_seats',
  'security',
  'owner_nudge',
  'owner_announcement',
  'owner_portfolio_alert',
  'owner_weekly_digest',
  'crm_sync_unhealthy',
  'company_info.field_flagged',
]);

export const REP_INBOX_NOTIFICATION_TYPES = new Set([
  ...GAMIFICATION_NOTIFICATION_TYPES,
  ...REP_PERSONAL_NOTIFICATION_TYPES,
  'invite_received',
  'call_insight_pending',
]);

export const DEAL_FEED_SHARED_NOTIFICATION_TYPES = new Set([
  'drop.published',
  'drop.tagged',
  'reply.on_your_drop',
  'recognition.received',
  'drop.rejected',
  'flock.like',
  'flock.comment',
  'flock.reply',
  'flock.share',
  'flock.mention',
  'flock.follow',
]);

function normalizeInboxRole(role?: string | null): 'admin' | 'salesrep' {
  if (!role) return 'salesrep';
  const value = role.toLowerCase();
  if (value === 'admin' || value === 'owner' || value === 'manager' || value === 'superadmin') {
    return 'admin';
  }
  return 'salesrep';
}

export function isGamificationNotificationType(type: string | undefined | null): boolean {
  return GAMIFICATION_NOTIFICATION_TYPES.has(String(type || '').toLowerCase());
}

export function notificationVisibleForRole(
  type: string | undefined | null,
  role?: string | null,
): boolean {
  const t = String(type || '').toLowerCase();
  const canonical = normalizeInboxRole(role);
  if (DEAL_FEED_SHARED_NOTIFICATION_TYPES.has(t) || t === 'daily_digest') return true;
  if (t === 'drop.flagged_needs_review' || t === 'company_info.field_flagged') return canonical === 'admin';
  if (canonical === 'admin') {
    return !REP_INBOX_NOTIFICATION_TYPES.has(t);
  }
  if (ADMIN_ONLY_NOTIFICATION_TYPES.has(t)) return false;
  return REP_INBOX_NOTIFICATION_TYPES.has(t);
}

export function dedupeNotificationsById<T extends { id?: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((n) => {
    const id = String(n.id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function notificationContentKey(item: {
  type?: string;
  title?: string;
  created_at?: string;
}): string {
  const created = String(item.created_at || '');
  let createdKey = created.slice(0, 16);
  const parsed = Date.parse(created);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    createdKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}T${String(d.getUTCHours()).padStart(2, '0')}:${String(
      d.getUTCMinutes(),
    ).padStart(2, '0')}`;
  }
  return `${String(item.type || '').toLowerCase().trim()}|${String(item.title || '')
    .trim()
    .toLowerCase()}|${createdKey}`;
}

export function dedupeNotificationsByContent<
  T extends { type?: string; title?: string; created_at?: string },
>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((n) => {
    const key = notificationContentKey(n);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function dedupeNotifications<
  T extends { id?: string; type?: string; title?: string; created_at?: string },
>(list: T[]): T[] {
  return dedupeNotificationsByContent(dedupeNotificationsById(list));
}

export function shouldSkipNotification(item: {
  id?: string;
  title?: string;
}): boolean {
  const id = String(item.id || '');
  if (id === 'team_invites_pending_summary') return true;
  return / pending team invitation/i.test(String(item.title || ''));
}

export function filterNotificationsForRole<
  T extends { id?: string; type?: string; title?: string; created_at?: string },
>(list: T[], role?: string | null): T[] {
  return dedupeNotifications(
    list.filter(
      (n) => !shouldSkipNotification(n) && notificationVisibleForRole(n.type, role),
    ),
  );
}
