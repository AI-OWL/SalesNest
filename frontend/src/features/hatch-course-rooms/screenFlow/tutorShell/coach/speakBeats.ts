/**
 * Production coach narration via OpenAI TTS + HTMLAudioElement.
 * Same approach as the lesson-voice sandbox (browser speechSynthesis is unreliable).
 */

import { getAuthToken } from '@/lib/api/authFetch';

type ProgressCb = (index: number, total: number) => void;

export type SpeakBeatsHandlers = {
  onStart?: ProgressCb;
  onProgress?: ProgressCb;
  onDone?: () => void;
  onError?: (error: string, index: number) => void;
};

let chainId = 0;
let currentAudio: HTMLAudioElement | null = null;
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

export function stopCoachSpeech() {
  chainId += 1;
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch {
      /* noop */
    }
    currentAudio = null;
  }
}

async function fetchBeatMp3(text: string): Promise<Blob> {
  const cached = blobCache.get(text);
  if (cached) return cached;

  const pending = inFlight.get(text);
  if (pending) return pending;

  const request = (async () => {
    const token = await getAuthToken();
    if (!token) {
      throw new Error('Not authenticated — sign in to hear coach narration');
    }

    const res = await fetch('/api/hatch/learn/tts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      let detail = `TTS HTTP ${res.status}`;
      try {
        const j = (await res.json()) as { detail?: string };
        if (j?.detail) detail = typeof j.detail === 'string' ? j.detail : detail;
      } catch {
        /* noop */
      }
      throw new Error(detail);
    }

    const blob = await res.blob();
    if (!blob.size) throw new Error('Empty TTS audio');
    blobCache.set(text, blob);
    return blob;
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
  void fetchBeatMp3(t).catch(() => {
    /* prefetch miss is fine */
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
  if (!lines.length) return false;

  unlockHtmlAudio();

  chainId += 1;
  const myId = chainId;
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
  handlers.onProgress?.(0, lines.length);

  /** Brief breath between beats — keep short; TTS fetch latency already adds gap. */
  const PAUSE_BETWEEN_MS = 80;
  const PAUSE_ON_ERROR_MS = 450;

  const playAt = async (index: number) => {
    if (myId !== chainId) return;
    if (index >= lines.length) {
      handlers.onDone?.();
      return;
    }

    const text = lines[index];
    handlers.onProgress?.(index, lines.length);

    const nextText = index + 1 < lines.length ? lines[index + 1] : null;
    const nextPrefetch =
      nextText != null
        ? fetchBeatMp3(nextText).catch(() => undefined)
        : Promise.resolve(undefined);

    try {
      const blob = await fetchBeatMp3(text);
      if (myId !== chainId) return;

      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      const audio = new Audio(url);
      audio.preload = 'auto';
      currentAudio = audio;

      await new Promise<void>((resolve, reject) => {
        const onStart = () => {
          handlers.onStart?.(index, lines.length);
        };
        audio.addEventListener('play', onStart, { once: true });
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Audio element failed to play'));
        void audio.play().catch((err) => {
          reject(err instanceof Error ? err : new Error('Audio play blocked'));
        });
      });

      if (myId !== chainId) return;
      // Wait for next blob before the short pause so we don't stack TTS latency on top.
      await nextPrefetch;
      if (myId !== chainId) return;
      window.setTimeout(() => {
        void playAt(index + 1);
      }, PAUSE_BETWEEN_MS);
    } catch (err) {
      if (myId !== chainId) return;
      const message = err instanceof Error ? err.message : 'TTS failed';
      handlers.onError?.(message, index);
      handlers.onStart?.(index, lines.length);
      await nextPrefetch;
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
