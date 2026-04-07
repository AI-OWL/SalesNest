/**
 * Session list avatars — align with lead library (LeadRow: bg-cyan-700).
 * AI-backed sessions use indigo (cool blue, not teal) so they read clearly vs lead cyan.
 */
export type SessionAvatarKind = 'ai' | 'lead'

/** Matches `LeadRow` / lead library train-on-leads avatars */
export const SESSION_AVATAR_LEAD_CLASSNAME =
  'bg-cyan-700 text-white font-bold dark:bg-cyan-700'

/** Playground, library AI, synthetic ai_practice leads */
export const SESSION_AVATAR_AI_CLASSNAME =
  'bg-indigo-800 text-white font-bold dark:bg-indigo-800'

export function sessionAvatarClassName(kind: SessionAvatarKind): string {
  return kind === 'lead' ? SESSION_AVATAR_LEAD_CLASSNAME : SESSION_AVATAR_AI_CLASSNAME
}
