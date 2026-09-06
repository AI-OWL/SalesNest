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
