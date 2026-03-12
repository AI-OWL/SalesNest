/**
 * Audio Playback Hook
 *
 * Plays PCM16 audio from AI with queuing for smooth playback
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
  const audioQueueRef = useRef<AudioBuffer[]>([]);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const isPlayingRef = useRef(false);

  // Initialize AudioContext
  useEffect(() => {
    audioContextRef.current = new AudioContext({ sampleRate });

    return () => {
      audioContextRef.current?.close();
    };
  }, [sampleRate]);

  /**
   * Play next audio chunk in queue
   */
  const playNextInQueue = useCallback(() => {
    const audioContext = audioContextRef.current;

    if (!audioContext || audioQueueRef.current.length === 0) {
      // Queue empty, stop playback
      isPlayingRef.current = false;
      setState((prev) => ({ ...prev, isPlaying: false, queueLength: 0 }));
      onPlaybackEnd?.();
      return;
    }

    // Get next chunk from queue
    const audioBuffer = audioQueueRef.current.shift()!;

    // Create source
    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContext.destination);

    currentSourceRef.current = source;
    isPlayingRef.current = true;

    setState((prev) => ({
      ...prev,
      isPlaying: true,
      queueLength: audioQueueRef.current.length,
    }));

    // Play next chunk when this one ends
    source.onended = () => {
      playNextInQueue();
    };

    // Start playback
    source.start(0);

    // Notify listeners
    if (audioQueueRef.current.length === 0) {
      onPlaybackStart?.();
    }
  }, [onPlaybackStart, onPlaybackEnd]);

  /**
   * Add audio chunk to playback queue
   */
  const queueAudio = useCallback(async (base64Audio: string) => {
    try {
      if (!audioContextRef.current) {
        throw new Error('AudioContext not initialized');
      }

      // Convert base64 PCM16 to AudioBuffer
      const audioBuffer = await pcm16Base64ToAudioBuffer(base64Audio, sampleRate);

      // Add to queue
      audioQueueRef.current.push(audioBuffer);

      setState((prev) => ({ ...prev, queueLength: audioQueueRef.current.length }));

      // Start playback if not already playing
      if (!isPlayingRef.current) {
        playNextInQueue();
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to queue audio');
      console.error('Audio queue error:', error);
      setState((prev) => ({ ...prev, error: error.message }));
      onError?.(error);
    }
  }, [sampleRate, onError, playNextInQueue]);

  /**
   * Clear playback queue and stop current playback
   */
  const clearQueue = useCallback(() => {
    // Stop current playback
    if (currentSourceRef.current) {
      try {
        currentSourceRef.current.stop();
      } catch (e) {
        // Ignore errors from stopping
      }
      currentSourceRef.current = null;
    }

    // Clear queue
    audioQueueRef.current = [];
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

      // Convert base64 PCM16 to AudioBuffer
      const audioBuffer = await pcm16Base64ToAudioBuffer(base64Audio, sampleRate);

      // Create and play source immediately
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);

      currentSourceRef.current = source;

      setState((prev) => ({ ...prev, isPlaying: true }));
      onPlaybackStart?.();

      source.onended = () => {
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
