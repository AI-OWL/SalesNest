/**
 * Audio Playback Hook
 *
 * Plays PCM16 audio from AI with queuing and gapless scheduling for smooth,
 * human-like playback. Uses a single AudioContext and GainNode to avoid
 * gaps, clicks, and "satellite" artifacts over long calls.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { pcm16Base64ToAudioBuffer } from './pcm-converter';

export interface AudioPlaybackOptions {
  sampleRate?: number; // Sample rate (default: 24000)
  onPlaybackStart?: () => void;
  onPlaybackEnd?: () => void;
  onError?: (error: Error) => void;
}

export interface AudioPlaybackState {
  isPlaying: boolean;
  queueLength: number;
  error: string | null;
}

export function useAudioPlayback(options: AudioPlaybackOptions = {}) {
  const {
    sampleRate = 24000,
    onPlaybackStart,
    onPlaybackEnd,
    onError,
  } = options;

  const [state, setState] = useState<AudioPlaybackState>({
    isPlaying: false,
    queueLength: 0,
    error: null,
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const audioQueueRef = useRef<AudioBuffer[]>([]);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const isPlayingRef = useRef(false);
  const nextStartTimeRef = useRef(0);

  // Single AudioContext for all playback (avoids context leak and drift over long calls)
  useEffect(() => {
    const ctx = new AudioContext({ sampleRate });
    audioContextRef.current = ctx;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    gain.connect(ctx.destination);
    gainNodeRef.current = gain;

    const resume = () => {
      if (ctx.state === 'suspended') ctx.resume();
    };
    window.addEventListener('click', resume, { once: true });
    window.addEventListener('keydown', resume, { once: true });
    window.addEventListener('touchstart', resume, { once: true });

    return () => {
      window.removeEventListener('click', resume);
      window.removeEventListener('keydown', resume);
      window.removeEventListener('touchstart', resume);
      gainNodeRef.current = null;
      ctx.close();
      audioContextRef.current = null;
    };
  }, [sampleRate]);

  /**
   * Play next chunk with gapless scheduling so there are no gaps or clicks between chunks.
   */
  const playNextInQueue = useCallback(() => {
    const ctx = audioContextRef.current;
    const gainNode = gainNodeRef.current;

    if (!ctx || !gainNode || audioQueueRef.current.length === 0) {
      isPlayingRef.current = false;
      nextStartTimeRef.current = 0;
      setState((prev) => ({ ...prev, isPlaying: false, queueLength: 0 }));
      onPlaybackEnd?.();
      return;
    }

    const wasIdle = !currentSourceRef.current;
    const audioBuffer = audioQueueRef.current.shift()!;
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gainNode);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now;
    }
    const startTime = nextStartTimeRef.current;
    const duration = audioBuffer.duration;
    nextStartTimeRef.current = startTime + duration;

    currentSourceRef.current = source;
    isPlayingRef.current = true;
    setState((prev) => ({
      ...prev,
      isPlaying: true,
      queueLength: audioQueueRef.current.length,
    }));

    if (wasIdle) onPlaybackStart?.();

    source.onended = () => {
      currentSourceRef.current = null;
      playNextInQueue();
    };

    source.start(startTime);
    source.stop(startTime + duration);
  }, [onPlaybackStart, onPlaybackEnd]);

  /**
   * Add audio chunk to playback queue. Uses playback context for buffer creation.
   */
  const queueAudio = useCallback(
    async (base64Audio: string) => {
      try {
        const ctx = audioContextRef.current;
        if (!ctx) {
          throw new Error('AudioContext not initialized');
        }
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        const audioBuffer = await pcm16Base64ToAudioBuffer(base64Audio, sampleRate, ctx);
        audioQueueRef.current.push(audioBuffer);
        setState((prev) => ({ ...prev, queueLength: audioQueueRef.current.length }));

        if (!isPlayingRef.current) {
          playNextInQueue();
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to queue audio');
        setState((prev) => ({ ...prev, error: error.message }));
        onError?.(error);
      }
    },
    [sampleRate, onError, playNextInQueue]
  );

  /**
   * Clear playback queue and stop current playback
   */
  const clearQueue = useCallback(() => {
    if (currentSourceRef.current) {
      try {
        currentSourceRef.current.stop();
      } catch {
        // ignore
      }
      currentSourceRef.current = null;
    }
    audioQueueRef.current = [];
    isPlayingRef.current = false;
    nextStartTimeRef.current = 0;
    setState({ isPlaying: false, queueLength: 0, error: null });
    onPlaybackEnd?.();
  }, [onPlaybackEnd]);

  /**
   * Play audio immediately (bypass queue)
   */
  const playImmediate = useCallback(
    async (base64Audio: string) => {
      try {
        const ctx = audioContextRef.current;
        if (!ctx) throw new Error('AudioContext not initialized');
        if (ctx.state === 'suspended') await ctx.resume();

        const audioBuffer = await pcm16Base64ToAudioBuffer(base64Audio, sampleRate, ctx);
        const gainNode = gainNodeRef.current;
        if (!gainNode) throw new Error('AudioContext not initialized');
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(gainNode);
        currentSourceRef.current = source;
        setState((prev) => ({ ...prev, isPlaying: true }));
        onPlaybackStart?.();
        source.onended = () => {
          currentSourceRef.current = null;
          setState((prev) => ({ ...prev, isPlaying: false }));
          onPlaybackEnd?.();
        };
        source.start(0);
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to play audio');
        setState((prev) => ({ ...prev, error: error.message }));
        onError?.(error);
      }
    },
    [sampleRate, onPlaybackStart, onPlaybackEnd, onError]
  );

  return {
    // State
    isPlaying: state.isPlaying,
    queueLength: state.queueLength,
    error: state.error,

    // Actions
    queueAudio,
    clearQueue,
    playImmediate,
  };
}
