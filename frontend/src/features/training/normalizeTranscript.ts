import type { TranscriptLine } from '@/components/training/SessionTranscriptView';

export type TranscriptEntryLike = {
  role?: string;
  speaker?: string;
  content?: string;
  message?: string;
  text?: string;
  timestamp?: string | null;
};

function entryText(entry: TranscriptEntryLike): string {
  const raw = entry.content ?? entry.message ?? entry.text ?? '';
  return typeof raw === 'string' ? raw.trim() : '';
}

function entrySpeaker(entry: TranscriptEntryLike): 'user' | 'ai' {
  const role = String(entry.role ?? entry.speaker ?? '').toLowerCase();
  if (role === 'user' || role === 'rep' || role === 'salesrep') return 'user';
  return 'ai';
}

export function normalizeTranscriptMessages(entries: unknown): TranscriptLine[] {
  if (!Array.isArray(entries)) return [];
  const out: TranscriptLine[] = [];
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as TranscriptEntryLike;
    const text = entryText(entry);
    if (!text) continue;
    out.push({
      speaker: entrySpeaker(entry),
      text,
      timestamp: typeof entry.timestamp === 'string' && entry.timestamp ? entry.timestamp : new Date().toISOString(),
    });
  }
  return out;
}

export function transcriptHasText(entries: unknown): boolean {
  return normalizeTranscriptMessages(entries).length > 0;
}

const STT_JUNK =
  /^(?:um+|uh+|hmm+|mm+|ah+|oh+|mhm+|huh+|okay|ok|yes|no|hi|hello|hey|thanks|thank you|bye|\.+|…+\??|\?+)$/i;
const GREETING_ONLY =
  /^(?:(?:hi|hello|hey|yo|hiya|howdy)(?:\s+(?:there|again|everyone|folks|team))?|good\s+(?:morning|afternoon|evening)|thanks?(?:\s+you)?(?:\s+(?:so\s+much|again))?|bye|goodbye|see\s+ya|see\s+you)[.!?]*$/i;

/** True when a single rep line advances the conversation (not filler/greeting/repeats). */
export function userTurnIsMeaningful(text: string): boolean {
  const raw = text.trim();
  if (raw.length < 8 || STT_JUNK.test(raw) || GREETING_ONLY.test(raw)) return false;
  const words = raw.match(/[A-Za-z']+/g) ?? [];
  if (words.length < 2) return false;
  const lowered = words.map((w) => w.toLowerCase());
  if (new Set(lowered).size === 1) return false;
  const letterChars = words.reduce((n, w) => n + w.length, 0);
  if (words.length < 3 && letterChars < 12) return false;
  return letterChars >= 6;
}

/** Count meaningful rep turns (P0: need ≥2 before overall score). */
export function countMeaningfulRepTurns(
  entries: Array<{ speaker?: string; role?: string; text?: string; content?: string }> | unknown,
): number {
  if (!Array.isArray(entries)) return 0;
  let n = 0;
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as TranscriptEntryLike & { speaker?: string };
    const role = String(entry.role ?? entry.speaker ?? '').toLowerCase();
    if (role !== 'user' && role !== 'rep' && role !== 'salesrep' && role !== 'human') continue;
    if (userTurnIsMeaningful(entryText(entry))) n += 1;
  }
  return n;
}

/** True when the learner said at least one real advancing line. */
export function learnerSpokeEnough(
  entries: Array<{ speaker?: string; role?: string; text?: string; content?: string }> | unknown,
): boolean {
  return countMeaningfulRepTurns(entries) >= 1;
}
