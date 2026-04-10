/**
 * Audio Playback Hook
 *
 * Plays PCM16 audio from AI with queuing for smooth playback
 */

import { useState, useRef, useCallback, useEffect, type MutableRefObject } from 'react';
import { pcm16Base64ToFloat32 } from './pcm-converter';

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
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const isPlayingRef = useRef(false);
  const nextStartTimeRef = useRef(0);
  const gainNodeRef = useRef<GainNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const queueCountRef = useRef(0);
  /** True while audio is scheduled or playing — for barge-in even if Zustand lags. */
  const playbackBusyRef = useRef(false);
  const endTimerRef = useRef<number | null>(null);

  // Initialize AudioContext
  useEffect(() => {
    const ctx = new AudioContext({ sampleRate });
    const gain = ctx.createGain();
    // Slight attenuation prevents clipping/click harshness on chunk boundaries.
    gain.gain.value = 0.92;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 2.5;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.08;

    gain.connect(compressor);
    compressor.connect(ctx.destination);

    audioContextRef.current = ctx;
    gainNodeRef.current = gain;
    compressorRef.current = compressor;

    return () => {
      if (endTimerRef.current) {
        window.clearTimeout(endTimerRef.current);
        endTimerRef.current = null;
      }
      audioContextRef.current?.close();
    };
  }, [sampleRate]);

  /**
   * Add audio chunk to playback queue
   */
  const queueAudio = useCallback(async (base64Audio: string) => {
    try {
      const audioContext = audioContextRef.current;
      const gainNode = gainNodeRef.current;
      if (!audioContext || !gainNode) {
        throw new Error('AudioContext not initialized');
      }

      if (!base64Audio || typeof base64Audio !== 'string') {
        return;
      }

      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      const float32 = pcm16Base64ToFloat32(base64Audio) as Float32Array<ArrayBuffer>;
      // Skip empty / near-empty chunks — they schedule 0-duration buffers and cause
      // rapid play/end flicker plus false "AI finished" states.
      if (float32.length < 32) {
        return;
      }
      const audioBuffer = audioContext.createBuffer(1, float32.length, sampleRate);
      audioBuffer.copyToChannel(float32, 0);

      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(gainNode);

      const now = audioContext.currentTime;
      const scheduledStart = Math.max(now + 0.003, nextStartTimeRef.current);
      source.start(scheduledStart);
      nextStartTimeRef.current = scheduledStart + audioBuffer.duration;

      activeSourcesRef.current.push(source);
      queueCountRef.current += 1;
      playbackBusyRef.current = true;

      if (!isPlayingRef.current) {
        isPlayingRef.current = true;
        onPlaybackStart?.();
      }

      setState((prev) => ({
        ...prev,
        isPlaying: true,
        queueLength: queueCountRef.current,
      }));

      source.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
        queueCountRef.current = Math.max(0, queueCountRef.current - 1);

        if (queueCountRef.current === 0) {
          if (endTimerRef.current) {
            window.clearTimeout(endTimerRef.current);
          }
          // Tiny settle delay avoids rapid false stop/start flips.
          endTimerRef.current = window.setTimeout(() => {
            isPlayingRef.current = false;
            playbackBusyRef.current = false;
            setState((prev) => ({ ...prev, isPlaying: false, queueLength: 0 }));
            onPlaybackEnd?.();
            endTimerRef.current = null;
          }, 48);
        } else {
          setState((prev) => ({ ...prev, queueLength: queueCountRef.current }));
        }
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to queue audio');
      console.error('Audio queue error:', error);
      setState((prev) => ({ ...prev, error: error.message }));
      onError?.(error);
    }
  }, [sampleRate, onError, onPlaybackStart, onPlaybackEnd]);

  /**
   * Clear playback queue and stop current playback
   */
  const clearQueue = useCallback(() => {
    if (endTimerRef.current) {
      window.clearTimeout(endTimerRef.current);
      endTimerRef.current = null;
    }

    // Stop all scheduled/current sources to halt immediately on barge-in.
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
      } catch (e) {
        // Ignore errors from stopping
      }
    }
    activeSourcesRef.current = [];

    queueCountRef.current = 0;
    playbackBusyRef.current = false;
    nextStartTimeRef.current = 0;
    isPlayingRef.current = false;

    setState({
      isPlaying: false,
      queueLength: 0,
      error: null,
    });

    onPlaybackEnd?.();
  }, [onPlaybackEnd]);

  /**
   * Play audio immediately (bypass queue)
   */
  const playImmediate = useCallback(async (base64Audio: string) => {
    try {
      if (!audioContextRef.current) {
        throw new Error('AudioContext not initialized');
      }
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }
      const float32 = pcm16Base64ToFloat32(base64Audio) as Float32Array<ArrayBuffer>;
      if (float32.length < 32) {
        return;
      }
      const audioBuffer = audioContextRef.current.createBuffer(1, float32.length, sampleRate);
      audioBuffer.copyToChannel(float32, 0);

      // Create and play source immediately
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(gainNodeRef.current || audioContextRef.current.destination);

      currentSourceRef.current = source;

      playbackBusyRef.current = true;
      setState((prev) => ({ ...prev, isPlaying: true }));
      onPlaybackStart?.();

      source.onended = () => {
        playbackBusyRef.current = false;
        setState((prev) => ({ ...prev, isPlaying: false }));
        onPlaybackEnd?.();
      };

      source.start(0);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to play audio');
      console.error('Audio playback error:', error);
      setState((prev) => ({ ...prev, error: error.message }));
      onError?.(error);
    }
  }, [sampleRate, onPlaybackStart, onPlaybackEnd, onError]);

  /**
   * Call from a user gesture (tap/click) so the AudioContext is allowed to play TTS
   * (browser autoplay policies — especially Safari/iOS).
   */
  const resumeAudioFromUserGesture = useCallback(async () => {
    const ctx = audioContextRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }, []);

  return {
    // State
    isPlaying: state.isPlaying,
    queueLength: state.queueLength,
    error: state.error,

    // Actions
    queueAudio,
    clearQueue,
    playImmediate,
    resumeAudioFromUserGesture,
    /** Ref stays true while PCM chunks are queued/playing (sync, for mic barge-in). */
    playbackBusyRef: playbackBusyRef as MutableRefObject<boolean>,
  };
}
