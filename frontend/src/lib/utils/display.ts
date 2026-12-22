import type { User } from '@supabase/supabase-js';

export type DisplayNameInput = {
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
};

export type AuthNameProfile = {
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  organization_name?: string | null;
} | null;

/** True for strings that look like an email (avoid showing raw emails in UI copy). */
export function looksLikeEmail(value: string): boolean {
  return value.includes('@') && /\S+@\S+\.\S+/.test(value);
}

/** Drop digits so greetings and sidebar names stay a person's name. */
export function stripNameDigits(value: string | null | undefined): string {
  return (value || '').replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
}

/** First word of a person name (workspace lists, greetings). Leaves emails and empty strings alone. */
export function firstNameFromLabel(label: string | null | undefined): string {
  const raw = stripNameDigits(label);
  if (!raw) return '';
  if (looksLikeEmail(raw)) return raw;
  const token = raw.split(/\s+/)[0] ?? '';
  return token || raw;
}

function titleCaseName(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function nameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const clean = stripNameDigits(local.replace(/[._\-]+/g, ' '));
  if (!clean) return 'there';
  return titleCaseName(clean.toLowerCase());
}

export function personNameFromParts(
  firstName?: string | null,
  lastName?: string | null,
  fullName?: string | null,
): string {
  const first = stripNameDigits(firstName);
  const last = stripNameDigits(lastName);
  if (first && last) return `${first} ${last}`;
  const full = stripNameDigits(fullName);
  if (full && !looksLikeEmail(full)) return full;
  if (first) return first;
  return '';
}

export function extractDisplayName(user: DisplayNameInput): string {
  const fromParts = personNameFromParts(user.firstName, user.lastName, user.name);
  if (fromParts) return fromParts;
  const email = user.email?.trim();
  if (!email || !email.includes('@')) return 'there';
  return nameFromEmail(email);
}

/** Map Supabase user + optional app profile into a display name (never the raw email). */
export function displayNameFromAuth(user: User | null, profile: AuthNameProfile): string {
  if (!user?.email) return 'there';
  const meta = user.user_metadata as Record<string, string | undefined> | undefined;
  const fromProfile = personNameFromParts(profile?.first_name, profile?.last_name, profile?.full_name);
  if (fromProfile) return fromProfile;
  const fromMeta = personNameFromParts(
    meta?.first_name || meta?.given_name,
    meta?.last_name || meta?.family_name,
    meta?.full_name || meta?.name,
  );
  if (fromMeta) return fromMeta;
  return extractDisplayName({ email: user.email });
}

/** First + last name for greetings and the sidebar. Falls back to a cleaned single name. */
export function greetingFirstNameFromAuth(user: User | null, profile: AuthNameProfile): string {
  return displayNameFromAuth(user, profile);
}

export function organizationNameFromProfile(profile: AuthNameProfile | Record<string, unknown> | null): string {
  if (!profile) return '';
  const raw = (profile as { organization_name?: unknown }).organization_name;
  return typeof raw === 'string' ? raw.trim() : '';
}
