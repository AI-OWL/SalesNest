/**
 * Audio Recording Hook
 *
 * Captures microphone audio and converts to PCM16 at 24kHz for the voice agent.
 * Prefers AudioWorklet (low latency, main-thread friendly); falls back to ScriptProcessorNode.
 */

import { useState, useRef, useCallback } from 'react';
import { isLiveKitVoiceTransport } from '@/features/voice/livekit/voiceTransport';
import { float32ToPCM16, arrayBufferToBase64 } from './pcm-converter';

export interface AudioRecorderOptions {
  sampleRate?: number; // Target sample rate (default: 24000)
  onAudioData?: (base64Audio: string) => void;
  onError?: (error: Error) => void;
  chunkDuration?: number; // Interval to flush uplink (default: 48ms)
  /**
   * Client-side speech detection for barge-in. Called with peak amplitude in this chunk.
   */
  onSpeechStart?: (maxAmplitude: number) => void;
  /** Normalized 0 to 1 mic level for UI meters (derived from peak amplitude per flush). */
  onMicLevel?: (level: number) => void;
  speechStartThreshold?: number; // default 0.048 , above typical room noise for barge-in hints
}

export interface AudioRecorderState {
  isRecording: boolean;
  isPaused: boolean;
  error: string | null;
}

function captureWorkletUrl(): string {
  if (typeof window === 'undefined') return '/audio/capture-processor.js';
  return `${window.location.origin}/audio/capture-processor.js`;
}

export function useAudioRecorder(options: AudioRecorderOptions = {}) {
  const useLiveKit = isLiveKitVoiceTransport();
  const {
    sampleRate = 24000,
    onAudioData,
    onError,
    chunkDuration = 48,
    onSpeechStart,
    onMicLevel,
    speechStartThreshold = 0.048,
  } = options;

  const [state, setState] = useState<AudioRecorderState>({
    isRecording: false,
    isPaused: false,
    error: null,
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioBufferRef = useRef<Float32Array[]>([]);
  const isSpeechRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const usingWorkletRef = useRef(false);
  const inputEnabledRef = useRef(true);
  const onAudioDataRef = useRef(onAudioData);
  const onErrorRef = useRef(onError);
  const onSpeechStartRef = useRef(onSpeechStart);
  const onMicLevelRef = useRef(onMicLevel);

  onAudioDataRef.current = onAudioData;
  onErrorRef.current = onError;
  onSpeechStartRef.current = onSpeechStart;
  onMicLevelRef.current = onMicLevel;

  const setInputEnabled = useCallback((enabled: boolean) => {
    inputEnabledRef.current = enabled;
    audioBufferRef.current = [];
    if (!enabled) {
      isSpeechRef.current = false;
    }
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }, []);

  const resampleToTargetRate = useCallback(
    (audioData: Float32Array, fromRate: number, toRate: number): Float32Array => {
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
    },
    [],
  );

  const flushBuffer = useCallback(
    (audioContext: AudioContext) => {
      if (!inputEnabledRef.current) {
        audioBufferRef.current = [];
        return;
      }
      if (audioBufferRef.current.length === 0) return;
      try {
        const totalLength = audioBufferRef.current.reduce((sum, arr) => sum + arr.length, 0);
        const combined = new Float32Array(totalLength);
        let offset = 0;
        for (const chunk of audioBufferRef.current) {
          combined.set(chunk, offset);
          offset += chunk.length;
        }
        audioBufferRef.current = [];

        let maxAmplitude = 0;
        for (let i = 0; i < combined.length; i += 8) {
          maxAmplitude = Math.max(maxAmplitude, Math.abs(combined[i]));
        }

        const now = Date.now();
        if (maxAmplitude >= speechStartThreshold) {
          lastSpeechAtRef.current = now;
          if (!isSpeechRef.current) {
            isSpeechRef.current = true;
            onSpeechStartRef.current?.(maxAmplitude);
          }
        } else if (isSpeechRef.current && now - lastSpeechAtRef.current > 250) {
          isSpeechRef.current = false;
        }

        const resampled = resampleToTargetRate(combined, audioContext.sampleRate, sampleRate);
        const pcm16 = float32ToPCM16(resampled);
        const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);
        onAudioDataRef.current?.(base64);
        // VU meter: suppress very low peaks so the bar tracks speech, not HVAC/fan noise
        const noiseFloor = 0.018;
        const adj = Math.max(0, maxAmplitude - noiseFloor);
        const level = adj <= 0 ? 0 : Math.min(1, Math.sqrt(adj * 7));
        onMicLevelRef.current?.(level);
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to process audio');
        console.error('[AudioRecorder] Processing error:', error);
        onErrorRef.current?.(error);
      }
    },
    [resampleToTargetRate, sampleRate, speechStartThreshold],
  );

  const startRecording = useCallback(async () => {
    if (useLiveKit) return;
    try {
      const audioConstraints = {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        googEchoCancellation: true,
        googNoiseSuppression: true,
        googAutoGainControl: true,
        googHighpassFilter: true,
      } as MediaTrackConstraints & Record<string, unknown>;
      try {
        const sup = navigator.mediaDevices.getSupportedConstraints?.();
        if (sup && 'voiceIsolation' in sup && (sup as Record<string, boolean>).voiceIsolation) {
          audioConstraints.voiceIsolation = true;
        }
      } catch {
        /* ignore */
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      streamRef.current = stream;
      inputEnabledRef.current = true;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = true;
      });

      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      const source = audioContext.createMediaStreamSource(stream);
      const silenceGain = audioContext.createGain();
      silenceGain.gain.value = 0;

      let workletOk = false;
      try {
        await audioContext.audioWorklet.addModule(captureWorkletUrl());
        const workletNode = new AudioWorkletNode(audioContext, 'salesnest-capture', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1,
          processorOptions: { bufferSize: 4096 },
        });
        workletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
          if (ev.data?.length) {
            audioBufferRef.current.push(new Float32Array(ev.data));
          }
        };
        source.connect(workletNode);
        workletNode.connect(silenceGain);
        silenceGain.connect(audioContext.destination);
        workletNodeRef.current = workletNode;
        usingWorkletRef.current = true;
        workletOk = true;
      } catch (we) {
        console.warn('[AudioRecorder] AudioWorklet unavailable, using ScriptProcessor fallback:', we);
        usingWorkletRef.current = false;
      }

      if (!workletOk) {
        const processor = audioContext.createScriptProcessor(4096, 1, 1);
        audioProcessorRef.current = processor;
        processor.onaudioprocess = (e) => {
          const inputData = e.inputBuffer.getChannelData(0);
          audioBufferRef.current.push(new Float32Array(inputData));
        };
        source.connect(processor);
        processor.connect(silenceGain);
        silenceGain.connect(audioContext.destination);
      }

      intervalRef.current = setInterval(() => {
        flushBuffer(audioContext);
      }, chunkDuration);

      setState({
        isRecording: true,
        isPaused: false,
        error: null,
      });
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
  }, [chunkDuration, flushBuffer, onError, useLiveKit]);

  const stopRecording = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      } catch {
        /* ignore */
      }
      workletNodeRef.current = null;
    }

    if (audioProcessorRef.current) {
      try {
        audioProcessorRef.current.disconnect();
      } catch {
        /* ignore */
      }
      audioProcessorRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    audioBufferRef.current = [];
    usingWorkletRef.current = false;
    isSpeechRef.current = false;
    inputEnabledRef.current = true;

    setState({
      isRecording: false,
      isPaused: false,
      error: null,
    });
  }, []);

  const pauseRecording = useCallback(() => {
    if (state.isRecording && !state.isPaused) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setState((prev) => ({ ...prev, isPaused: true }));
    }
  }, [state.isRecording, state.isPaused]);

  const resumeRecording = useCallback(() => {
    if (state.isRecording && state.isPaused && audioContextRef.current) {
      const audioContext = audioContextRef.current;
      intervalRef.current = setInterval(() => {
        flushBuffer(audioContext);
      }, chunkDuration);
      setState((prev) => ({ ...prev, isPaused: false }));
    }
  }, [state.isRecording, state.isPaused, chunkDuration, flushBuffer]);

  const toggleRecording = useCallback(async () => {
    if (state.isRecording) {
      stopRecording();
    } else {
      await startRecording();
    }
  }, [state.isRecording, startRecording, stopRecording]);

  return {
    isRecording: state.isRecording,
    isPaused: state.isPaused,
    error: state.error,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    setInputEnabled,
    toggleRecording,
  };
}
