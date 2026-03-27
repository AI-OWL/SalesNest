/**
 * useRingtone Hook
 *
 * Web Audio API synthesizer that generates a North American phone ring
 * (440Hz + 480Hz dual-tone, ~1.5s on / 2s off cadence).
 */

import { useRef, useCallback, useState, useEffect } from 'react';

export function useRingtone() {
  const ctxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const playRingBurst = useCallback((ctx: AudioContext) => {
    const now = ctx.currentTime;
    const duration = 1.5;

    // Two oscillators for dual-tone (440Hz + 480Hz)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.frequency.value = 440;
    osc2.frequency.value = 480;
    osc1.type = 'sine';
    osc2.type = 'sine';

    gain.gain.setValueAtTime(0.2, now);
    // Fade out at end of burst
    gain.gain.setValueAtTime(0.2, now + duration - 0.05);
    gain.gain.linearRampToValueAtTime(0, now + duration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration);
    osc2.stop(now + duration);
  }, []);

  const startRinging = useCallback(() => {
    if (ctxRef.current) return; // already playing

    const AudioContextCtor =
      typeof window !== 'undefined' &&
      (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!AudioContextCtor) return;

    const ctx = new AudioContextCtor();
    ctxRef.current = ctx;
    setIsPlaying(true);

    const arm = () => {
      if (ctxRef.current !== ctx || ctx.state === 'closed') return;
      playRingBurst(ctx);
      intervalRef.current = setInterval(() => {
        if (ctxRef.current && ctxRef.current.state !== 'closed') {
          playRingBurst(ctxRef.current);
        }
      }, 3500);
    };

    // Resume required after user gesture on many browsers; safe to call every time
    void ctx.resume().then(arm).catch(arm);
  }, [playRingBurst]);

  const stopRinging = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (ctxRef.current) ctxRef.current.close().catch(() => {});
    };
  }, []);

  return { startRinging, stopRinging, isPlaying };
}
