/**
 * Sandbox coach narration via OpenAI TTS + HTMLAudioElement.
 *
 * Chrome speechSynthesis on many Macs reports speaking=true but never fires
 * onstart and produces no audible output. Server TTS sidesteps that entirely.
 */

import { getAuthToken } from '@/lib/api/authFetch';

type ProgressCb = (index: number, total: number) => void;

export type SpeakBeatsHandlers = {
  onStart?: ProgressCb;
  onProgress?: ProgressCb;
  /** Beat audio finished — idle during the gap before the next beat. */
  onBeatEnd?: ProgressCb;
  onDone?: () => void;
  onError?: (error: string, index: number) => void;
};

let chainId = 0;
let currentAudio: HTMLAudioElement | null = null;
let speechPaused = false;
let pauseWaiters: Array<() => void> = [];
const blobCache = new Map<string, Blob>();
const objectUrls: string[] = [];

/** Tiny silent wav — unlocks HTMLAudio autoplay inside the click gesture. */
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

export function setSandboxSpeechPaused(paused: boolean) {
  speechPaused = paused;
  if (currentAudio) {
    try {
      if (paused) {
        currentAudio.pause();
      } else {
        void currentAudio.play().catch(() => {
          /* ignore */
        });
      }
    } catch {
      /* noop */
    }
  }
  if (!paused) flushPauseWaiters();
}

async function waitWhilePaused(myId: number) {
  while (speechPaused && myId === chainId) {
    await new Promise<void>((resolve) => {
      pauseWaiters.push(resolve);
    });
  }
}

export function ensureSpeechVoices(): Promise<SpeechSynthesisVoice[]> {
  // Kept for mount warm-up API compatibility; TTS path does not need voices.
  return Promise.resolve([]);
}

export function stopSandboxSpeech() {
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
  flushPauseWaiters();
}

async function fetchBeatMp3(text: string): Promise<Blob> {
  const cached = blobCache.get(text);
  if (cached) return cached;

  const token = await getAuthToken();
  if (!token) {
    throw new Error('Not authenticated — sign in to hear coach narration');
  }

  const res = await fetch('/api/hatch/learn/sandbox/tts', {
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
}

let audioUnlocked = false;
const unlockListeners = new Set<() => void>();

/** Call from any user gesture on the sandbox so autoplay is allowed afterward. */
export function unlockSandboxAudio() {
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

/** Fires once when audio becomes unlocked (first gesture). */
export function onSandboxAudioUnlocked(fn: () => void): () => void {
  unlockListeners.add(fn);
  return () => {
    unlockListeners.delete(fn);
  };
}

export function prefetchSandboxBeat(text: string) {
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
        /* ignore — best-effort unlock */
      });
  } catch {
    /* noop */
  }
}

/**
 * Speak beats via OpenAI TTS.
 * Prefer calling after unlockSandboxAudio() (any prior click on the sandbox).
 */
export function speakBeatsFromUserGesture(
  beats: string[],
  handlers: SpeakBeatsHandlers = {},
): boolean {
  const lines = beats.map((b) => b.trim()).filter(Boolean);
  if (!lines.length) {
    console.warn('[sandbox-speech] no beats to speak');
    return false;
  }

  // Best-effort unlock (no-ops if autoplay already allowed)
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

  console.info('[sandbox-speech] starting TTS chain', {
    beats: lines.length,
    engine: 'openai-tts',
    audioUnlocked,
  });

  // Kick first fetch immediately
  void fetchBeatMp3(lines[0]).catch(() => undefined);

  const playAt = async (index: number) => {
    if (myId !== chainId) return;
    if (index >= lines.length) {
      console.info('[sandbox-speech] TTS chain complete');
      handlers.onDone?.();
      return;
    }

    const text = lines[index];
    handlers.onProgress?.(index, lines.length);

    if (index + 1 < lines.length) {
      void fetchBeatMp3(lines[index + 1]).catch(() => {
        /* prefetch miss is fine */
      });
    }

    try {
      console.info('[sandbox-speech] tts fetch', { index, text: text.slice(0, 60) });
      const blob = await fetchBeatMp3(text);
      if (myId !== chainId) return;

      await waitWhilePaused(myId);
      if (myId !== chainId) return;

      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      const audio = new Audio(url);
      audio.preload = 'auto';
      currentAudio = audio;

      await new Promise<void>((resolve, reject) => {
        const onStart = () => {
          console.info('[sandbox-speech] audio onplay (start)', {
            index,
            text: text.slice(0, 60),
          });
          handlers.onStart?.(index, lines.length);
        };
        audio.addEventListener('play', onStart, { once: true });
        audio.onended = () => {
          console.info('[sandbox-speech] audio onended', { index });
          resolve();
        };
        audio.onerror = () => {
          reject(new Error('Audio element failed to play'));
        };
        if (speechPaused) return;
        void audio.play().catch((err) => {
          console.warn('[sandbox-speech] audio.play blocked', err);
          reject(err instanceof Error ? err : new Error('Audio play blocked'));
        });
      });

      if (currentAudio === audio) currentAudio = null;
      handlers.onBeatEnd?.(index, lines.length);

      if (myId !== chainId) return;
      await waitWhilePaused(myId);
      if (myId !== chainId) return;
      window.setTimeout(() => {
        void playAt(index + 1);
      }, 320);
    } catch (err) {
      if (myId !== chainId) return;
      const message = err instanceof Error ? err.message : 'TTS failed';
      console.error('[sandbox-speech] tts error', { index, message });
      handlers.onError?.(message, index);
      handlers.onStart?.(index, lines.length);
      await waitWhilePaused(myId);
      if (myId !== chainId) return;
      window.setTimeout(() => {
        void playAt(index + 1);
      }, 450);
    }
  };

  void playAt(0);
  return true;
}

/** Optional cleanup when leaving the sandbox page. */
export function disposeSandboxSpeechCache() {
  stopSandboxSpeech();
  blobCache.clear();
  revokeObjectUrls();
}
