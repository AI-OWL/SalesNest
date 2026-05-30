/** Canonical invite flow — send form at `/team/invite` (optional `?email=` prefill). */
export function teamInviteHref(email?: string | null): string {
  const base = '/team/invite';
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return base;
  return `${base}?email=${encodeURIComponent(normalized)}`;
}
