/**
 * Detect spokenBeats on generated read-block content (new courses).
 * Presence of beats is the local gate for the coach player UX.
 */

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanBeats(value: unknown): string[] {
  return asList(value)
    .map((b) => (typeof b === 'string' ? b.trim() : ''))
    .filter(Boolean);
}

export function contentHasSpokenBeats(raw: Record<string, unknown> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return false;

  const top = cleanBeats(raw.spokenBeats);
  if (top.length >= 2) return true;

  const roots = [raw, asRecord(raw.payload), asRecord(raw.content), asRecord(raw.screen)];
  for (const root of roots) {
    if (cleanBeats(root.spokenBeats).length >= 2) return true;
    for (const key of ['sections', 'reading_sections', 'lesson_content', 'content'] as const) {
      for (const item of asList(root[key])) {
        if (cleanBeats(asRecord(item).spokenBeats).length >= 2) return true;
      }
    }
  }
  return false;
}

export function normalizeSpokenBeats(value: unknown): string[] {
  return cleanBeats(value);
}
