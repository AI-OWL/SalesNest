/**
 * Practice desk view logic. No network here, so the rules can be tested directly.
 * The server decides listing status; these helpers only shape what it returned.
 */

import type { DeskSession, FieldGroupHint, InputType, Library, StatusPill } from './api';

export const NOT_VERIFIED = 'Not verified';

export type RailTab = 'library' | 'facts' | 'verify' | 'practice' | 'history';

export const RAIL_TABS: { id: RailTab; label: string }[] = [
  { id: 'library', label: 'Library' },
  { id: 'facts', label: 'Facts' },
  { id: 'verify', label: 'Verify' },
  { id: 'practice', label: 'Practice' },
  { id: 'history', label: 'History' },
];

export const FIELD_GROUP_OPTIONS: { value: FieldGroupHint | 'any'; label: string }[] = [
  { value: 'any', label: 'Any field' },
  { value: 'identity', label: 'Identity' },
  { value: 'property', label: 'Property' },
  { value: 'area', label: 'Area' },
  { value: 'agent_notes', label: 'Agent notes' },
];

const URL_RE = /https?:\/\/[^\s<>"]+/i;

export function isRailTab(value: string | null | undefined): value is RailTab {
  return RAIL_TABS.some((tab) => tab.id === value);
}

/** Route composer content to the backend's input types. A file always wins; any link means "url". */
export function composerPayload(
  text: string,
  fileId: string | null,
  hint: FieldGroupHint | 'any',
): { input_type: InputType; raw_input: string; attached_file_id?: string; hinted_field_group?: FieldGroupHint } | null {
  const raw = text.trim();
  const hinted = hint === 'any' ? undefined : hint;
  if (fileId) return { input_type: 'file_ref', raw_input: raw, attached_file_id: fileId, hinted_field_group: hinted };
  if (!raw) return null;
  return { input_type: URL_RE.test(raw) ? 'url' : 'text', raw_input: raw, hinted_field_group: hinted };
}

export function pillTone(pill: StatusPill): string {
  switch (pill) {
    case 'Active':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'Stale':
      return 'bg-[color:color-mix(in_oklab,var(--amber)_20%,transparent)] text-[color:var(--amber)]';
    case 'Historical':
      return 'bg-violet-500/15 text-violet-700 dark:text-violet-300';
    case 'Unverified':
      return 'bg-[var(--s2)] text-[color:var(--t2)]';
    default:
      return 'bg-[var(--s2)] text-[color:var(--t3)]';
  }
}

export function recents(library: Library): DeskSession[] {
  return library.sessions
    .filter((session) => !session.folder_id)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function inFolder(library: Library, folderId: string): DeskSession[] {
  return library.sessions
    .filter((session) => session.folder_id === folderId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function patchSession(library: Library, id: string, change: Partial<DeskSession>): Library {
  const apply = (rows: DeskSession[]) => rows.map((row) => (row.id === id ? { ...row, ...change } : row));
  return { ...library, sessions: apply(library.sessions), shared: apply(library.shared) };
}

/** Optimistic rename. Returns the next library and the snapshot to roll back to on failure. */
export function optimisticRename(library: Library, id: string, title: string): { next: Library; previous: Library } | null {
  const trimmed = title.trim();
  if (!trimmed) return null;
  return { next: patchSession(library, id, { title: trimmed, title_source: 'user' }), previous: library };
}

export function removeSession(library: Library, id: string): Library {
  return {
    ...library,
    sessions: library.sessions.filter((row) => row.id !== id),
    shared: library.shared.filter((row) => row.id !== id),
  };
}

export function upsertSession(library: Library, session: DeskSession): Library {
  const exists = library.sessions.some((row) => row.id === session.id);
  return {
    ...library,
    sessions: exists
      ? library.sessions.map((row) => (row.id === session.id ? session : row))
      : [session, ...library.sessions],
  };
}

export function displayValue(value: string | null | undefined, source?: string | null): string {
  if (source === 'not_verified') return NOT_VERIFIED;
  if (value == null || !value.trim()) return NOT_VERIFIED;
  return value;
}

export function sourceLabel(source: string, detail: string | null | undefined): string {
  if (source === 'not_verified') return NOT_VERIFIED;
  if (detail) return detail;
  if (source === 'mls_feed') return 'MLS feed';
  if (source === 'agent_upload') return 'Uploaded file';
  return 'Agent note';
}

export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return 'never';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'never';
  const seconds = Math.max(0, Math.round((now.getTime() - then) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function archetypeTitle(value: string | null | undefined): string {
  if (!value) return 'Practice';
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function statusTitle(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function completionLabel(status: string, score: number | null): string {
  if (status === 'completed') return score != null ? `Completed (${score})` : 'Completed';
  if (status === 'in_progress') return 'In progress';
  return 'Not started';
}

const NUDGE_DISMISS_KEY = 'sn-practice-desk-nudge-dismissed';

export function nudgeDismissed(sessionId: string, message: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = JSON.parse(window.localStorage.getItem(NUDGE_DISMISS_KEY) || '{}') as Record<string, string>;
    return raw[sessionId] === message;
  } catch {
    return false;
  }
}

/** Dismissal is per message: a new next-best action brings the banner back. */
export function dismissNudge(sessionId: string, message: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.parse(window.localStorage.getItem(NUDGE_DISMISS_KEY) || '{}') as Record<string, string>;
    raw[sessionId] = message;
    window.localStorage.setItem(NUDGE_DISMISS_KEY, JSON.stringify(raw));
  } catch {
    // Storage is optional; the banner simply shows again.
  }
}
