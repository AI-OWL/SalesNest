/**
 * Synthesized Web Audio phone ringback tone (`440 Hz + 480 Hz`, North American cadence).
 * Plays while a call is in `'ringing'` state and fades out cleanly on connect / cancel / unmount.
 */

export interface RingtoneController {
  start: () => void;
  stop: (options?: { fadeOutMs?: number }) => void;
  isPlaying: () => boolean;
}

export function createPhoneRingtone(options?: { volume?: number }): RingtoneController {
  const peakGain = Math.max(0.01, Math.min(0.2, options?.volume ?? 0.065));

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let oscA: OscillatorNode | null = null;
  let oscB: OscillatorNode | null = null;
  let cadenceTimer: ReturnType<typeof setInterval> | null = null;
  let releaseTimer: ReturnType<typeof setTimeout> | null = null;
  let playing = false;

  const scheduleBurst = () => {
    if (!ctx || !masterGain || !playing) return;
    const now = ctx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(0.0001, now);
      // Soft 25ms attack, hold ~1.8s, soft 40ms release (zero harsh click).
      masterGain.gain.linearRampToValueAtTime(peakGain, now + 0.025);
      masterGain.gain.setValueAtTime(peakGain, now + 1.82);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + 1.88);
    } catch {
      /* AudioContext already closing */
    }
  };

  const cleanup = () => {
    if (cadenceTimer) {
      clearInterval(cadenceTimer);
      cadenceTimer = null;
    }
    if (releaseTimer) {
      clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    try {
      oscA?.stop();
      oscB?.stop();
    } catch {
      /* already stopped */
    }
    oscA = null;
    oscB = null;
    masterGain = null;
    const currentCtx = ctx;
    ctx = null;
    if (currentCtx) {
      void currentCtx.close().catch(() => undefined);
    }
  };

  return {
    start: () => {
      if (playing || typeof window === 'undefined') return;
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;

      try {
        playing = true;
        ctx = new AC();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }

        masterGain = ctx.createGain();
        masterGain.gain.value = 0.0001;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 460;
        filter.Q.value = 1.2;

        oscA = ctx.createOscillator();
        oscA.type = 'sine';
        oscA.frequency.value = 440;

        oscB = ctx.createOscillator();
        oscB.type = 'sine';
        oscB.frequency.value = 480;

        oscA.connect(filter);
        oscB.connect(filter);
        filter.connect(masterGain);
        masterGain.connect(ctx.destination);

        oscA.start();
        oscB.start();

        scheduleBurst();
        cadenceTimer = setInterval(scheduleBurst, 4200);
      } catch {
        playing = false;
        cleanup();
      }
    },

    stop: (stopOpts) => {
      if (!playing && !ctx) return;
      playing = false;
      if (cadenceTimer) {
        clearInterval(cadenceTimer);
        cadenceTimer = null;
      }
      const fadeMs = Math.max(0, Math.min(600, stopOpts?.fadeOutMs ?? 180));
      if (ctx && masterGain && fadeMs > 0) {
        try {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setTargetAtTime(0.0001, now, fadeMs / 3000);
          releaseTimer = setTimeout(cleanup, fadeMs + 30);
          return;
        } catch {
          /* fall through to immediate cleanup */
        }
      }
      cleanup();
    },

    isPlaying: () => playing,
  };
}
