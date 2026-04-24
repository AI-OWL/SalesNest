/**
 * Light “message received” chime for Company DNA chat — Web Audio, no external files.
 * Browsers may block until the user has interacted; call {@link tryResumeUserAudio} from a click/pointerdown once.
 */
let sharedCtx: AudioContext | null = null;

function getContext(): AudioContext {
  if (typeof window === 'undefined') {
    throw new Error('Audio is browser-only');
  }
  if (!sharedCtx) {
    sharedCtx = new AudioContext();
  }
  return sharedCtx;
}

/**
 * Unlocks the AudioContext on first user gesture. Safe to call repeatedly; no-ops if already running.
 */
export function tryResumeUserAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const c = getContext();
    if (c.state === 'suspended') void c.resume();
  } catch {
    /* ignore */
  }
}

/**
 * Plays a short, pleasant two-part “pop / pluck” (teal-leaning) around ~880Hz + 1320Hz, ~120ms.
 */
export function playCompanyDnaMessagePop(options?: { volume?: number }): void {
  if (typeof window === 'undefined') return;
  const vol = Math.max(0, Math.min(0.35, options?.volume ?? 0.12));
  try {
    const ctx = getContext();
    if (ctx.state === 'suspended') {
      // Without prior user interaction this often stays silent; caller may have called tryResumeUserAudio.
      return;
    }

    const t0 = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, t0);
    master.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    master.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
    master.connect(ctx.destination);

    const mkPluck = (freq: number, at: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0 + at);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.28, t0 + at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.09);
      osc.connect(g);
      g.connect(master);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.1);
    };

    // Soft “message in” chime: fifth interval, quick decay
    mkPluck(880, 0.0);
    mkPluck(1320, 0.045);
  } catch {
    /* Autoplay or AudioContext not allowed */
  }
}
