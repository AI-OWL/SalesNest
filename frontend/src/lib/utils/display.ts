import type { User } from '@supabase/supabase-js';

export type DisplayNameInput = {
  name?: string | null;
  firstName?: string | null;
  email: string;
};

/** True for strings that look like an email (avoid showing raw emails in UI copy). */
export function looksLikeEmail(value: string): boolean {
  return value.includes('@') && /\S+@\S+\.\S+/.test(value);
}

/** First word of a person name (workspace lists, greetings). Leaves emails and empty strings alone. */
export function firstNameFromLabel(label: string | null | undefined): string {
  const raw = (label || '').trim();
  if (!raw) return '';
  if (looksLikeEmail(raw)) return raw;
  const token = raw.split(/\s+/)[0] ?? '';
  return token || raw;
}

export function extractDisplayName(user: DisplayNameInput): string {
  if (user.firstName?.trim()) {
    const first = firstNameFromLabel(user.firstName);
    if (first) return first;
  }
  if (user.name?.trim()) {
    const raw = user.name.trim();
    if (!looksLikeEmail(raw)) {
      const first = firstNameFromLabel(raw);
      if (first) return first;
    }
  }
  const email = user.email?.trim();
  if (!email || !email.includes('@')) return 'there';
  const local = email.split('@')[0] ?? '';
  const clean = local
    .replace(/[._\-]+/g, ' ')
    .replace(/\d+$/g, '')
    .trim();
  if (!clean) return 'there';
  const token = clean.split(/\s+/)[0] ?? '';
  if (!token) return 'there';
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

/** Map Supabase user + optional app profile into a short display name (never the raw email). */
export function displayNameFromAuth(
  user: User | null,
  profile: { full_name?: string | null; first_name?: string | null } | null,
): string {
  if (!user?.email) return 'there';
  const meta = user.user_metadata as Record<string, string | undefined> | undefined;
  const fromMetaRaw =
    meta?.first_name?.trim() ||
    meta?.given_name?.trim() ||
    meta?.full_name?.trim() ||
    meta?.name?.trim();
  const nameCandidate = (profile?.full_name?.trim() || fromMetaRaw || '').trim() || undefined;
  const sanitizedName = nameCandidate && !looksLikeEmail(nameCandidate) ? nameCandidate : undefined;
  return extractDisplayName({
    firstName: profile?.first_name ?? undefined,
    name: sanitizedName,
    email: user.email,
  });
}

/** First token only — use for greetings and sidebar so both surfaces match. */
export function greetingFirstNameFromAuth(
  user: User | null,
  profile: { full_name?: string | null; first_name?: string | null } | null,
): string {
  const raw = displayNameFromAuth(user, profile);
  if (raw === 'there') return raw;
  const token = raw.trim().split(/\s+/)[0];
  if (!token) return raw;
  return token.charAt(0).toUpperCase() + token.slice(1);
}
