/**
 * Where a notification click should land. Many backend producers omit `action_url`
 * (or point at routes the app no longer serves), so resolve by type as a fallback.
 * Returns null when the notification has no better home than the inbox itself.
 */

const TYPE_HREF: Record<string, string> = {
  // Rep training
  module_assigned: '/training',
  module_completed_rep: '/training',
  certification_passed: '/training',
  certification_failed: '/training',
  manager_feedback: '/training',
  call_insight_pending: '/training',
  persona_ready: '/training',
  streak: '/training',
  streak_risk: '/training',
  streak_milestone: '/training',
  call_completed: '/training/history',
  call_score_ready: '/training/history',
  perfect_call: '/training/history',
  points: '/hatch/learn/leaderboard',
  xp_milestone: '/hatch/learn/leaderboard',
  leaderboard: '/hatch/learn/leaderboard',
  achievement: '/profile',
  badge: '/profile',
  workspace_connect_reminder: '/settings/integrations',
  invite_received: '/settings?tab=team',

  // Admin / manager
  coaching_alert: '/workspace#coaching-alerts',
  coaching_course_ready: '/library',
  module_completed: '/library',
  module_completed_weekly: '/library',
  module_generation_ready: '/library',
  workspace_rep_gap: '/hatch/team-progress',
  rep_stalled: '/hatch/team-progress',
  team_milestone: '/hatch/team-progress',
  team: '/settings?tab=team',
  invite_accepted: '/settings?tab=team',
  invite_expired: '/settings?tab=team',
  dna_gaps: '/companydna',
  'company_info.field_flagged': '/companydna',
  billing_seats: '/billing',
  security: '/settings?tab=security',
  crm_sync_unhealthy: '/settings/integrations',
  owner_nudge: '/owner',
  owner_announcement: '/owner',
  owner_portfolio_alert: '/owner',
  owner_weekly_digest: '/owner/briefing',

  // Flock
  'drop.flagged_needs_review': '/flock/moderation',
};

/**
 * Paths already stored in notifications that the app no longer serves. `keepRest` carries the
 * remaining path and query over to the replacement. Keep in sync with redirects in next.config.js.
 */
const RETIRED_PREFIXES: { prefix: string; replacement: string | null; keepRest?: boolean }[] = [
  { prefix: '/practice-desk', replacement: '/open-house' },
  { prefix: '/leads', replacement: null },
  { prefix: '/dashboard/clients', replacement: '/ops/clients', keepRest: true },
  { prefix: '/dashboard/engagement', replacement: '/ops/engagement', keepRest: true },
  { prefix: '/dashboard/generation', replacement: '/ops/generation', keepRest: true },
  { prefix: '/dashboard/metering', replacement: '/ops/metering', keepRest: true },
  { prefix: '/dashboard/reliability', replacement: '/ops/reliability', keepRest: true },
  { prefix: '/dashboard/support', replacement: '/ops/support', keepRest: true },
  { prefix: '/ops/finance', replacement: '/ops/metering' },
  { prefix: '/ops/marketing', replacement: '/ops/leads' },
  { prefix: '/ops/people', replacement: '/ops/clients' },
];

/** In-app path for a stored link: undefined when unusable, null when it has no live destination. */
export function resolveAppHref(raw: string | null | undefined): string | null | undefined {
  const url = String(raw ?? '').trim();
  if (!url) return undefined;
  if (!url.startsWith('/') || url.startsWith('//')) return undefined;
  for (const { prefix, replacement, keepRest } of RETIRED_PREFIXES) {
    const rest = url.slice(prefix.length);
    if (url.startsWith(prefix) && (rest === '' || /^[/?#]/.test(rest))) {
      return replacement && keepRest ? replacement + rest : replacement;
    }
  }
  return url;
}

export function notificationHref(item: { type?: string | null; action_url?: string | null }): string | null {
  const fromServer = resolveAppHref(item.action_url);
  if (fromServer !== undefined) return fromServer;
  const type = String(item.type ?? '').toLowerCase();
  if (TYPE_HREF[type]) return TYPE_HREF[type];
  if (type.startsWith('flock.') || type.startsWith('drop.') || type.startsWith('reply.') || type.startsWith('recognition.')) {
    return '/flock';
  }
  return null;
}
