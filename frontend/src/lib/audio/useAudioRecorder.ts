/**
 * Audio Recording Hook
 *
 * Captures microphone audio and converts to PCM16 at 24kHz for OpenAI
 * Uses Web Audio API directly to avoid encoding/decoding issues
 */

import { useState, useRef, useCallback } from 'react';
import { float32ToPCM16, resampleAudio, arrayBufferToBase64 } from './pcm-converter';

export interface AudioRecorderOptions {
  sampleRate?: number; // Target sample rate (default: 24000)
  onAudioData?: (base64Audio: string) => void; // Callback for each audio chunk
  onError?: (error: Error) => void;
  chunkDuration?: number; // Duration of each chunk in ms (default: 80ms)
  /**
   * Optional lightweight client-side VAD (for barge-in responsiveness).
   * Called when audio amplitude crosses the threshold (speech start).
   */
  onSpeechStart?: (maxAmplitude: number) => void;
  speechStartThreshold?: number; // Float32 amplitude threshold (default: 0.02)
}

export interface AudioRecorderState {
  isRecording: boolean;
  isPaused: boolean;
  error: string | null;
}

export function useAudioRecorder(options: AudioRecorderOptions = {}) {
  const {
    sampleRate = 24000,
    onAudioData,
    onError,
    chunkDuration = 80, // Smaller chunks → faster uplink for VAD / barge-in
    onSpeechStart,
    speechStartThreshold = 0.02,
  } = options;

  const [state, setState] = useState<AudioRecorderState>({
    isRecording: false,
    isPaused: false,
    error: null,
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioBufferRef = useRef<Float32Array[]>([]);
  const isSpeechRef = useRef(false);
  const lastSpeechAtRef = useRef(0);

  /**
   * Start recording from microphone
   */
  const startRecording = useCallback(async () => {
    try {
      console.log('[AudioRecorder] Starting recording...');

      // Request microphone access — echo cancellation is critical to avoid mic picking up bot output
      const audioConstraints: MediaTrackConstraints = {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      // Chrome 117+ — stronger echo rejection for speaker→mic bleed (voice calls)
      try {
        const sup = navigator.mediaDevices.getSupportedConstraints?.();
        if (sup && 'voiceIsolation' in sup && (sup as Record<string, boolean>).voiceIsolation) {
          (audioConstraints as Record<string, unknown>).voiceIsolation = true;
        }
      } catch {
        /* ignore */
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });

      streamRef.current = stream;
      console.log('[AudioRecorder] Microphone access granted');

      // Create AudioContext
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      console.log('[AudioRecorder] AudioContext created, sample rate:', audioContext.sampleRate);

      // Create MediaStreamSource
      const source = audioContext.createMediaStreamSource(stream);

      // Create ScriptProcessor for raw audio data
      // Buffer size 4096 gives us chunks every ~93ms at 44.1kHz
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      audioProcessorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        audioBufferRef.current.push(new Float32Array(inputData));
      };

      // Connect nodes: source -> processor -> GainNode(0) -> destination
      // Mic must NOT be audible: route through gain 0 so the graph runs but no mic audio is output.
      // This removes echo completely (no programmatic path for mic to speakers).
      const silenceGain = audioContext.createGain();
      silenceGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silenceGain);
      silenceGain.connect(audioContext.destination);

      // Send audio chunks at regular intervals
      intervalRef.current = setInterval(() => {
        if (audioBufferRef.current.length > 0) {
          try {
            // Combine all buffered chunks
            const totalLength = audioBufferRef.current.reduce((sum, arr) => sum + arr.length, 0);
            const combined = new Float32Array(totalLength);
            let offset = 0;
            for (const chunk of audioBufferRef.current) {
              combined.set(chunk, offset);
              offset += chunk.length;
            }
            audioBufferRef.current = [];

            // Lightweight amplitude check (used for client-side barge-in)
            let maxAmplitude = 0;
            for (let i = 0; i < combined.length; i += 16) {
              maxAmplitude = Math.max(maxAmplitude, Math.abs(combined[i]));
            }

            // Speech start detection
            const now = Date.now();
            if (maxAmplitude >= speechStartThreshold) {
              lastSpeechAtRef.current = now;
              if (!isSpeechRef.current) {
                isSpeechRef.current = true;
                onSpeechStart?.(maxAmplitude);
              }
            } else {
              // Consider speech ended if we've been under threshold for ~250ms
              if (isSpeechRef.current && now - lastSpeechAtRef.current > 250) {
                isSpeechRef.current = false;
              }
            }

            // Resample to target rate (24kHz)
            const resampled = resampleToTargetRate(combined, audioContext.sampleRate, sampleRate);

            // Convert to PCM16
            const pcm16 = float32ToPCM16(resampled);

            // Convert to base64
            const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);

            // Send to callback
            onAudioData?.(base64);
          } catch (err) {
            const error = err instanceof Error ? err : new Error('Failed to process audio');
            console.error('[AudioRecorder] Processing error:', error);
            onError?.(error);
          }
        }
      }, chunkDuration);

      setState({
        isRecording: true,
        isPaused: false,
        error: null,
      });

      console.log('[AudioRecorder] Recording started successfully');
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to start recording');
      console.error('[AudioRecorder] Failed to start recording:', error);
      setState((prev) => ({
        ...prev,
        isRecording: false,
        error: error.message,
      }));
      onError?.(error);
    }
  }, [sampleRate, chunkDuration, onAudioData, onError, onSpeechStart, speechStartThreshold]);

  /**
   * Simple resampler for Float32Array
   */
  const resampleToTargetRate = (audioData: Float32Array, fromRate: number, toRate: number): Float32Array => {
    if (fromRate === toRate) return audioData;

    const sampleRateRatio = fromRate / toRate;
    const newLength = Math.round(audioData.length / sampleRateRatio);
    const resampled = new Float32Array(newLength);

    for (let i = 0; i < newLength; i++) {
      const sourceIndex = i * sampleRateRatio;
      const index1 = Math.floor(sourceIndex);
      const index2 = Math.min(index1 + 1, audioData.length - 1);
      const fraction = sourceIndex - index1;

      resampled[i] = audioData[index1] * (1 - fraction) + audioData[index2] * fraction;
    }

    return resampled;
  };

  /**
   * Stop recording and release microphone
   */
  const stopRecording = useCallback(() => {
    console.log('[AudioRecorder] Stopping recording...');

    // Clear interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    // Disconnect audio processor
    if (audioProcessorRef.current) {
      audioProcessorRef.current.disconnect();
      audioProcessorRef.current = null;
    }

    // Close AudioContext
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    // Stop all tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    // Clear buffer
    audioBufferRef.current = [];

    setState({
      isRecording: false,
      isPaused: false,
      error: null,
    });

    console.log('[AudioRecorder] Recording stopped');
  }, []);

  /**
   * Pause recording temporarily
   * Note: ScriptProcessor doesn't support pause, so we stop sending data
   */
  const pauseRecording = useCallback(() => {
    if (state.isRecording && !state.isPaused) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setState((prev) => ({ ...prev, isPaused: true }));
    }
  }, [state.isRecording, state.isPaused]);

  /**
   * Resume recording after pause
   */
  const resumeRecording = useCallback(() => {
    if (state.isRecording && state.isPaused && audioContextRef.current) {
      const audioContext = audioContextRef.current;

      // Restart the interval
      intervalRef.current = setInterval(() => {
        if (audioBufferRef.current.length > 0) {
          try {
            const totalLength = audioBufferRef.current.reduce((sum, arr) => sum + arr.length, 0);
            const combined = new Float32Array(totalLength);
            let offset = 0;
            for (const chunk of audioBufferRef.current) {
              combined.set(chunk, offset);
              offset += chunk.length;
            }
            audioBufferRef.current = [];

            const resampled = resampleToTargetRate(combined, audioContext.sampleRate, sampleRate);
            const pcm16 = float32ToPCM16(resampled);
            const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);

            onAudioData?.(base64);
          } catch (err) {
            const error = err instanceof Error ? err : new Error('Failed to process audio');
            console.error('[AudioRecorder] Processing error:', error);
            onError?.(error);
          }
        }
      }, chunkDuration);

      setState((prev) => ({ ...prev, isPaused: false }));
    }
  }, [state.isRecording, state.isPaused, sampleRate, chunkDuration, onAudioData, onError]);

  /**
   * Toggle recording on/off
   */
  const toggleRecording = useCallback(async () => {
    if (state.isRecording) {
      stopRecording();
    } else {
      await startRecording();
    }
  }, [state.isRecording, startRecording, stopRecording]);

  return {
    // State
    isRecording: state.isRecording,
    isPaused: state.isPaused,
    error: state.error,

    // Actions
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    toggleRecording,
  };
}
