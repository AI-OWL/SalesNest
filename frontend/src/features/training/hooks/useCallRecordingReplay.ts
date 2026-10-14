'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, getAuthToken } from '@/lib/api/authFetch';
import {
  getCallRecordingStatus,
  subscribeCallRecordingStatus,
  type CallRecordingStatus,
} from '@/features/voice/livekit/callRecorder';

export type ReplayMoment = {
  id: string;
  kind: 'objection' | 'coaching';
  status: 'missed' | 'handled';
  title: string;
  buyer_line: string | null;
  rep_line: string | null;
  why: string | null;
  better_line: string | null;
  start_ms: number;
  end_ms: number;
  rep_start_ms: number | null;
};

export type ReplayLine = {
  speaker: 'user' | 'ai';
  text: string;
  start_ms: number;
  end_ms: number;
};

export type CallRecordingReplayPayload = {
  status: 'ready' | 'missing';
  recording: {
    content_type: string | null;
    size_bytes: number | null;
    duration_ms: number | null;
    uploaded_at: string | null;
  } | null;
  approximate_timing?: boolean;
  scored?: boolean;
  timeline: ReplayLine[];
  moments: ReplayMoment[];
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const SCORE_POLL_MS = 5_000;
const SCORE_POLL_MAX = 36;

function useLocalUploadStatus(sessionId: string): CallRecordingStatus | null {
  return useSyncExternalStore(
    subscribeCallRecordingStatus,
    () => getCallRecordingStatus(sessionId),
    () => null,
  );
}

/**
 * Replay data for one practice call: recording info, per-line timeline, objection
 * moments, and an object URL for the audio. Waits on this tab's upload and on scoring.
 */
export function useCallRecordingReplay(sessionId: string, refreshKey?: unknown) {
  const uploadStatus = useLocalUploadStatus(sessionId);
  const [payload, setPayload] = useState<CallRecordingReplayPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioReloadKey, setAudioReloadKey] = useState(0);
  const pollCount = useRef(0);

  const load = useCallback(async () => {
    if (!sessionId) return;
    const res = await api.get<CallRecordingReplayPayload>(
      `/api/training/sessions/${encodeURIComponent(sessionId)}/recording`,
    );
    if (res.error || !res.data) {
      setError(res.status === 404 ? null : res.error || 'Could not load the recording');
      setPayload((prev) => prev ?? { status: 'missing', recording: null, timeline: [], moments: [] });
    } else {
      setError(null);
      setPayload(res.data);
    }
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    pollCount.current = 0;
    setLoading(true);
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (uploadStatus === 'saved') void load();
  }, [uploadStatus, load]);

  const ready = payload?.status === 'ready';
  const scored = Boolean(payload?.scored);
  useEffect(() => {
    if (!ready || scored) return;
    const id = window.setInterval(() => {
      pollCount.current += 1;
      if (pollCount.current > SCORE_POLL_MAX) {
        window.clearInterval(id);
        return;
      }
      void load();
    }, SCORE_POLL_MS);
    return () => window.clearInterval(id);
  }, [ready, scored, load]);

  useEffect(() => {
    if (!ready || !sessionId) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setAudioError(null);
    void (async () => {
      try {
        const token = await getAuthToken();
        const res = await fetch(
          `${API_BASE}/api/training/sessions/${encodeURIComponent(sessionId)}/recording/audio`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        );
        if (!res.ok) throw new Error(`status ${res.status}`);
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setAudioUrl(objectUrl);
      } catch {
        if (!cancelled) setAudioError('Could not load the call audio.');
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setAudioUrl(null);
    };
  }, [ready, sessionId, audioReloadKey]);

  const retryAudio = useCallback(() => setAudioReloadKey((k) => k + 1), []);

  return {
    payload,
    loading,
    error,
    uploadStatus,
    audioUrl,
    audioError,
    retryAudio,
    reload: load,
  };
}
