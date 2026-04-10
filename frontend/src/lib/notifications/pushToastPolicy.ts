/** Maps API notification feed `type` to keys in `profiles.onboarding_data.notification_preferences`. */

export const FEED_TYPE_TO_PREF_KEY: Record<string, string> = {
  streak: 'streak_reminder',
  streak_risk: 'streak_at_risk',
  streak_milestone: 'streak_milestone',
  call_completed: 'call_completed',
  call_score_ready: 'call_score_ready',
  perfect_call: 'perfect_call',
  achievement: 'badge_earned',
  research: 'research_complete',
  persona_ready: 'persona_created',
  team: 'team_member_joined',
  invite_received: 'team_member_joined',
  invite_accepted: 'invite_accepted',
};

type Prefs = Record<string, unknown>;

function isPushOn(prefs: Prefs, prefKey: string): boolean {
  const block = prefs[prefKey];
  if (!block || typeof block !== 'object') return false;
  return (block as { push?: boolean }).push === true;
}

/** In-app toasts from the notifications feed (poll). Ungated types (e.g. `points`) still show unless muted. */
export function shouldShowFeedPushToast(prefs: Prefs, feedType: string | undefined): boolean {
  if (prefs.mute_all === true) return false;
  const t = feedType?.trim();
  if (!t) return true;
  const prefKey = FEED_TYPE_TO_PREF_KEY[t];
  if (!prefKey) return true;
  return isPushOn(prefs, prefKey);
}

/** Toasts fired via `NOTIFICATION_TOAST_EVENT` (e.g. post-call). */
export function shouldShowClientPushToast(
  prefs: Prefs,
  preferenceKey?: string,
  toastId?: string,
): boolean {
  if (prefs.mute_all === true) return false;
  const key =
    preferenceKey ||
    (toastId?.startsWith('call_completed_') ? 'call_completed' : undefined);
  if (!key) return true;
  return isPushOn(prefs, key);
}
