/**
 * Sandbox-only spoken coach beats client + cache for /mockcourse.
 * Calls POST /api/hatch/learn/sandbox/spoken-script — never production tutor-chat.
 */

import { api } from '@/lib/api/authFetch';
import { SPOKEN_SCRIPT_SEEDS } from './spokenScriptSeeds';

/** Bumped when payload shape / generation contract changes. */
const STORAGE_KEY = 'sandbox-spoken-scripts-v3';

export type SpokenScriptRequest = {
  cacheKey: string;
  heading: string;
  body: string;
  items?: string[];
  lessonTitle?: string;
};

type CacheStore = Record<string, string[]>;

function normalizeBeats(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const beats = value
    .filter((b): b is string => typeof b === 'string')
    .map((b) => b.trim())
    .filter(Boolean);
  return beats.length >= 2 ? beats : null;
}

const memoryCache: CacheStore = {};
for (const [k, v] of Object.entries(SPOKEN_SCRIPT_SEEDS)) {
  const beats = normalizeBeats(v);
  if (beats) memoryCache[k] = beats;
}

function readLocal(): CacheStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: CacheStore = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const beats = normalizeBeats(v);
      if (beats) out[k] = beats;
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocal(store: CacheStore) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* quota / private mode */
  }
}

/** Sync peek — seeds + memory + localStorage. */
export function peekSpokenBeats(cacheKey: string): string[] | null {
  if (memoryCache[cacheKey]) return memoryCache[cacheKey];
  const local = readLocal();
  if (local[cacheKey]) {
    memoryCache[cacheKey] = local[cacheKey];
    return local[cacheKey];
  }
  return null;
}

/** @deprecated use peekSpokenBeats — kept for callers that join to a string */
export function peekSpokenScript(cacheKey: string): string | null {
  const beats = peekSpokenBeats(cacheKey);
  return beats ? beats.join(' ') : null;
}

export function putSpokenBeats(cacheKey: string, beats: string[]) {
  const cleaned = normalizeBeats(beats);
  if (!cleaned) return;
  memoryCache[cacheKey] = cleaned;
  const local = readLocal();
  local[cacheKey] = cleaned;
  writeLocal(local);
}

export async function fetchSandboxSpokenBeats(
  req: SpokenScriptRequest,
): Promise<string[]> {
  const cached = peekSpokenBeats(req.cacheKey);
  if (cached) return cached;

  const { data, error } = await api.post<{
    beats?: string[];
    spokenScript?: string;
    cache_key?: string;
  }>('/api/hatch/learn/sandbox/spoken-script', {
    heading: req.heading,
    body: req.body,
    items: req.items ?? [],
    lesson_title: req.lessonTitle ?? '',
    cache_key: req.cacheKey,
  });

  if (error) {
    throw new Error(
      (typeof error === 'string' && error) || 'Spoken script generation failed',
    );
  }

  let beats = normalizeBeats(data?.beats);
  if (!beats && data?.spokenScript?.trim()) {
    beats = data.spokenScript
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (beats.length < 2) beats = null;
  }
  if (!beats) {
    throw new Error('Spoken script generation failed');
  }

  putSpokenBeats(req.cacheKey, beats);
  return beats;
}

/** @deprecated */
export async function fetchSandboxSpokenScript(
  req: SpokenScriptRequest,
): Promise<string> {
  const beats = await fetchSandboxSpokenBeats(req);
  return beats.join(' ');
}

/** Build a stable cache key from lesson + section identity + body hash snippet. */
export function spokenScriptCacheKey(
  lessonId: string,
  sectionIndex: number,
  heading: string,
  body: string,
): string {
  const snippet = `${heading}|${body}`.slice(0, 120);
  // v3: verbatim middle beats — invalidate old paraphrased caches
  return `v3:${lessonId}:${sectionIndex}:${hashSnippet(snippet)}`;
}

function hashSnippet(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}
