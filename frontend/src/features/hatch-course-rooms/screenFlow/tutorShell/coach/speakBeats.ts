/**
 * Production coach narration via OpenAI TTS + HTMLAudioElement.
 * Same approach as the lesson-voice sandbox (browser speechSynthesis is unreliable).
 */

import { getAuthToken } from '@/lib/api/authFetch';

const LOG = '[coach-tts]';

function coachLog(event: string, detail?: Record<string, unknown>) {
  const ms = typeof performance !== 'undefined' ? Math.round(performance.now()) : Date.now();
  if (detail) console.log(LOG, `t=${ms}`, event, detail);
  else console.log(LOG, `t=${ms}`, event);
}

function preview(text: string, n = 48) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n)}…`;
}

type ProgressCb = (index: number, total: number) => void;

export type SpeakBeatsHandlers = {
  /** Beat becomes audible — avatar should talk. */
  onStart?: ProgressCb;
  onProgress?: ProgressCb;
  /**
   * Beat audio finished — avatar should idle during the gap before the next beat
   * (and while waiting on TTS fetch / PAUSE_BETWEEN_MS).
   */
  onBeatEnd?: ProgressCb;
  /** Full chain finished — avatar idle. */
  onDone?: () => void;
  onError?: (error: string, index: number) => void;
};

let chainId = 0;
let currentAudio: HTMLAudioElement | null = null;
/** Soft pause — keeps the beat chain; does not bump chainId. */
let speechPaused = false;
let pauseWaiters: Array<() => void> = [];
const blobCache = new Map<string, Blob>();
/** Coalesce concurrent TTS requests for the same text (prefetch + play share one fetch). */
const inFlight = new Map<string, Promise<Blob>>();
const objectUrls: string[] = [];

const SILENT_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function revokeObjectUrls() {
  for (const u of objectUrls) {
    try {
      URL.revokeObjectURL(u);
    } catch {
      /* noop */
    }
  }
  objectUrls.length = 0;
}

function flushPauseWaiters() {
  const waiters = pauseWaiters;
  pauseWaiters = [];
  for (const resolve of waiters) resolve();
}

/** Pause or resume the active coach TTS without aborting the beat chain. */
export function setCoachSpeechPaused(paused: boolean) {
  speechPaused = paused;
  coachLog('speech.paused', { paused, hadAudio: !!currentAudio });
  if (currentAudio) {
    try {
      if (paused) {
        currentAudio.pause();
      } else {
        void currentAudio.play().catch(() => {
          /* ignore play race */
        });
      }
    } catch {
      /* noop */
    }
  }
  if (!paused) flushPauseWaiters();
}

export function isCoachSpeechPaused() {
  return speechPaused;
}

async function waitWhilePaused(myId: number) {
  while (speechPaused && myId === chainId) {
    await new Promise<void>((resolve) => {
      pauseWaiters.push(resolve);
    });
  }
}

export function stopCoachSpeech() {
  const prev = chainId;
  chainId += 1;
  coachLog('stopCoachSpeech', { prevChain: prev, nextChain: chainId, hadAudio: !!currentAudio });
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch {
      /* noop */
    }
    currentAudio = null;
  }
  flushPauseWaiters();
}

async function fetchBeatMp3(text: string): Promise<Blob> {
  const cached = blobCache.get(text);
  if (cached) {
    coachLog('tts.cache_hit', { chars: text.length, preview: preview(text) });
    return cached;
  }

  const pending = inFlight.get(text);
  if (pending) {
    coachLog('tts.join_in_flight', { chars: text.length, preview: preview(text) });
    return pending;
  }

  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  coachLog('tts.fetch_start', { chars: text.length, preview: preview(text) });

  const request = (async () => {
    const authStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const token = await resolveAuthToken();
    const authMs = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - authStarted,
    );
    coachLog('tts.auth', { ms: authMs, hasToken: !!token });
    if (!token) {
      throw new Error('Not authenticated — sign in to hear coach narration');
    }

    const maxAttempts = 2;
    let lastDetail = 'TTS failed';
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const fetchStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const res = await fetch('/api/hatch/learn/tts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      });
      const networkMs = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - fetchStarted,
      );

      if (!res.ok) {
        let detail = `TTS HTTP ${res.status}`;
        try {
          const j = (await res.json()) as { detail?: string };
          if (j?.detail) detail = typeof j.detail === 'string' ? j.detail : detail;
        } catch {
          /* noop */
        }
        // Auth may have expired — clear cache so the next attempt refreshes.
        if (res.status === 401) cachedAuthToken = null;
        lastDetail = detail;
        const retryable = res.status === 429 || res.status === 502 || res.status === 503;
        coachLog('tts.fetch_error', {
          ms: networkMs,
          status: res.status,
          detail,
          attempt,
          willRetry: retryable && attempt < maxAttempts,
        });
        if (retryable && attempt < maxAttempts) {
          await new Promise((r) => window.setTimeout(r, 400 * attempt));
          continue;
        }
        throw new Error(detail);
      }

      const blob = await res.blob();
      const totalMs = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started,
      );
      const cacheHeader = res.headers.get('x-tts-cache');
      coachLog('tts.fetch_ok', {
        ms: totalMs,
        networkMs,
        bytes: blob.size,
        serverCache: cacheHeader,
        attempt,
        preview: preview(text),
      });
      if (!blob.size) throw new Error('Empty TTS audio');
      blobCache.set(text, blob);
      return blob;
    }
    throw new Error(lastDetail);
  })();

  inFlight.set(text, request);
  try {
    return await request;
  } finally {
    inFlight.delete(text);
  }
}

let audioUnlocked = false;
const unlockListeners = new Set<() => void>();
let cachedAuthToken: { token: string; at: number } | null = null;
const AUTH_TOKEN_TTL_MS = 60_000;

async function resolveAuthToken(): Promise<string | null> {
  const now = Date.now();
  if (cachedAuthToken && now - cachedAuthToken.at < AUTH_TOKEN_TTL_MS) {
    return cachedAuthToken.token;
  }
  const token = await getAuthToken();
  if (token) cachedAuthToken = { token, at: now };
  return token;
}

export function unlockCoachAudio() {
  if (typeof window === 'undefined') return;
  const was = audioUnlocked;
  audioUnlocked = true;
  unlockHtmlAudio();
  if (!was) {
    unlockListeners.forEach((fn) => {
      try {
        fn();
      } catch {
        /* noop */
      }
    });
  }
}

export function onCoachAudioUnlocked(fn: () => void): () => void {
  unlockListeners.add(fn);
  return () => {
    unlockListeners.delete(fn);
  };
}

export function prefetchCoachBeat(text: string) {
  const t = text.trim();
  if (!t) return;
  coachLog('prefetch', { chars: t.length, preview: preview(t) });
  void fetchBeatMp3(t).catch((err) => {
    coachLog('prefetch_fail', {
      preview: preview(t),
      error: err instanceof Error ? err.message : String(err),
    });
  });
}

function unlockHtmlAudio() {
  try {
    const a = new Audio(SILENT_WAV);
    a.volume = 0.01;
    void a
      .play()
      .then(() => {
        a.pause();
      })
      .catch(() => {
        /* ignore */
      });
  } catch {
    /* noop */
  }
}

export function speakCoachBeats(
  beats: string[],
  handlers: SpeakBeatsHandlers = {},
): boolean {
  const lines = beats.map((b) => b.trim()).filter(Boolean);
  if (!lines.length) {
    coachLog('speak.skip_empty');
    return false;
  }

  unlockHtmlAudio();

  chainId += 1;
  const myId = chainId;
  coachLog('speak.start', {
    chain: myId,
    beatCount: lines.length,
    previews: lines.map((l) => preview(l, 36)),
  });
  if (currentAudio) {
    try {
      currentAudio.pause();
    } catch {
      /* noop */
    }
    currentAudio = null;
  }

  // Kick first (and second) beat TTS immediately; play awaits the same in-flight promise.
  void fetchBeatMp3(lines[0]).catch(() => undefined);
  if (lines[1]) void fetchBeatMp3(lines[1]).catch(() => undefined);

  /** Short teacher-like breath between beats — not a long gap. */
  const PAUSE_BETWEEN_MS = 280;
  const PAUSE_ON_ERROR_MS = 220;

  const playAt = async (index: number) => {
    if (myId !== chainId) {
      coachLog('speak.aborted_stale', { chain: myId, current: chainId, index });
      return;
    }
    if (index >= lines.length) {
      if (currentAudio) {
        try {
          currentAudio.pause();
        } catch {
          /* noop */
        }
        currentAudio = null;
      }
      coachLog('speak.done', { chain: myId, beatCount: lines.length });
      handlers.onDone?.();
      return;
    }

    const text = lines[index];
    const beatStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
    coachLog('speak.beat', { chain: myId, index, preview: preview(text) });

    const nextText = index + 1 < lines.length ? lines[index + 1] : null;
    const nextPrefetch =
      nextText != null
        ? fetchBeatMp3(nextText).catch(() => undefined)
        : Promise.resolve(undefined);

    try {
      const blob = await fetchBeatMp3(text);
      if (myId !== chainId) {
        coachLog('speak.aborted_after_fetch', { chain: myId, current: chainId, index });
        return;
      }

      await waitWhilePaused(myId);
      if (myId !== chainId) return;

      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      const audio = new Audio(url);
      audio.preload = 'auto';
      currentAudio = audio;

      const playStarted = typeof performance !== 'undefined' ? performance.now() : Date.now();
      await new Promise<void>((resolve, reject) => {
        let marked = false;
        const markAudible = () => {
          if (marked) return;
          marked = true;
          const toAudibleMs = Math.round(
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) - beatStarted,
          );
          coachLog('speak.audible', { chain: myId, index, toAudibleMs, bytes: blob.size });
          handlers.onStart?.(index, lines.length);
          handlers.onProgress?.(index, lines.length);
        };
        audio.addEventListener('play', markAudible, { once: true });
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Audio element failed to play'));
        if (speechPaused) {
          // Stay parked until resume; play() will be kicked by setCoachSpeechPaused(false).
          return;
        }
        markAudible();
        void audio.play().catch((err) => {
          reject(err instanceof Error ? err : new Error('Audio play blocked'));
        });
      });

      const playMs = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - playStarted,
      );
      coachLog('speak.beat_ended', { chain: myId, index, playMs });

      if (currentAudio === audio) currentAudio = null;
      // Gap / breath before next beat — drop to idle so talking ↔ idle is seamless.
      handlers.onBeatEnd?.(index, lines.length);

      if (myId !== chainId) return;
      await waitWhilePaused(myId);
      if (myId !== chainId) return;
      // Wait for next blob before the short pause so we don't stack TTS latency on top.
      await nextPrefetch;
      if (myId !== chainId) return;
      await waitWhilePaused(myId);
      if (myId !== chainId) return;
      window.setTimeout(() => {
        void playAt(index + 1);
      }, PAUSE_BETWEEN_MS);
    } catch (err) {
      if (myId !== chainId) return;
      const message = err instanceof Error ? err.message : 'TTS failed';
      coachLog('speak.beat_error', { chain: myId, index, error: message });
      handlers.onError?.(message, index);
      handlers.onStart?.(index, lines.length);
      await nextPrefetch;
      if (myId !== chainId) return;
      await waitWhilePaused(myId);
      if (myId !== chainId) return;
      window.setTimeout(() => {
        void playAt(index + 1);
      }, PAUSE_ON_ERROR_MS);
    }
  };

  void playAt(0);
  return true;
}

export function disposeCoachSpeechCache() {
  stopCoachSpeech();
  blobCache.clear();
  inFlight.clear();
  revokeObjectUrls();
}
