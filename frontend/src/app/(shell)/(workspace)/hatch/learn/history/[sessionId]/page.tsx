'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  SessionReviewView,
  type SessionCoachingData,
  type ScoreBreakdown,
} from '@/components/training/SessionReviewView';
import type { TranscriptLine } from '@/components/training/SessionTranscriptView';
import { authFetch } from '@/lib/api/authFetch';
import { CallRecordingReplay } from '@/features/training/components/CallRecordingReplay';
import { normalizeTranscriptMessages } from '@/features/training/normalizeTranscript';
import { parsePracticeAgainMeta, practiceAgainHrefHasScenario, type PracticeAgainSessionMeta } from '@/features/training/practiceAgainHref';
import { resolveCoachingPracticeHref } from '@/features/training/resolveCoachingPracticeHref';
import { useAuthStore } from '@/store/authStore';

function coachingFromScoresPayload(data: {
  status?: string;
  scores?: {
    scores?: ScoreBreakdown;
    strengths?: string[];
    improvements?: string[];
    next_steps?: string[];
    metrics?: Record<string, unknown>;
    objections?: {
      total_raised?: number;
      total_overcome?: number;
      details?: Array<{
        objection?: string;
        overcome?: boolean;
        rep_response?: string;
        better_response?: string | null;
      }>;
    };
  };
}): SessionCoachingData | null {
  if (data?.status === 'ready' && data?.scores?.scores) {
    const obj = data.scores.objections;
    return {
      status: 'ready',
      scores: data.scores.scores,
      strengths: data.scores.strengths ?? [],
      improvements: data.scores.improvements ?? [],
      next_steps: data.scores.next_steps ?? [],
      metrics: data.scores.metrics ?? {},
      objections: obj
        ? {
            total_raised: obj.total_raised ?? 0,
            total_overcome: obj.total_overcome ?? 0,
            details: (obj.details ?? []).map((d) => ({
              objection: String(d.objection ?? ''),
              overcome: Boolean(d.overcome),
              rep_response: String(d.rep_response ?? ''),
              better_response: d.better_response ?? null,
            })),
          }
        : undefined,
    };
  }
  if (data?.status === 'pending') {
    return { status: 'pending' };
  }
  return null;
}

function isFinalScorePayload(data: {
  status?: string;
  scores?: { metrics?: Record<string, unknown> };
} | null): boolean {
  return (
    data?.status === 'ready' &&
    Boolean(data.scores) &&
    data.scores?.metrics?.source !== 'report_card'
  );
}

export default function HatchLearnSessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;

  const [messages, setMessages] = useState<TranscriptLine[]>([]);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [coaching, setCoaching] = useState<SessionCoachingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [sessionMeta, setSessionMeta] = useState<PracticeAgainSessionMeta>({});
  const [practiceAgainHref, setPracticeAgainHref] = useState<string | null>(null);
  const [practiceAgainBusy, setPracticeAgainBusy] = useState(false);
  const getToken = useAuthStore((s) => s.getToken);
  const scorePostedCountRef = useRef(0);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  useEffect(() => {
    setSessionLoaded(false);
    setSessionMeta({});
    setPracticeAgainHref(null);
  }, [sessionId]);

  const fetchSessionMeta = useCallback(async () => {
    const res = await authFetch<{ metadata?: unknown }>(`/api/training/sessions/${sessionId}`);
    if (res.data) {
      setSessionMeta(parsePracticeAgainMeta(res.data.metadata));
    }
    setSessionLoaded(true);
  }, [sessionId]);

  const fetchTranscript = useCallback(async (): Promise<boolean> => {
    const res = await authFetch<{
      transcript?: unknown[];
      duration_seconds?: number;
    }>(`/api/training/sessions/${sessionId}/transcript`);
    let lines = normalizeTranscriptMessages(res.data?.transcript);
    if (!lines.length) {
      const detail = await authFetch<{
        transcript?: unknown[];
        duration_seconds?: number;
      }>(`/api/scoring/sessions/${sessionId}/detail`);
      lines = normalizeTranscriptMessages(detail.data?.transcript);
      if (typeof detail.data?.duration_seconds === 'number' && detail.data.duration_seconds > 0) {
        setDurationSeconds(detail.data.duration_seconds);
      }
    }
    setMessages(lines);
    if (typeof res.data?.duration_seconds === 'number' && res.data.duration_seconds > 0) {
      setDurationSeconds(res.data.duration_seconds);
    }
    if (res.error && !lines.length) {
      setTranscriptError(res.error);
    } else {
      setTranscriptError(null);
    }
    return lines.length > 0;
  }, [sessionId]);

  const fetchScores = useCallback(async (): Promise<'ready' | 'pending' | 'empty'> => {
    const res = await authFetch<{
      status?: string;
      scores?: {
        scores?: ScoreBreakdown;
        strengths?: string[];
        improvements?: string[];
        next_steps?: string[];
        metrics?: Record<string, unknown>;
        objections?: {
          total_raised?: number;
          total_overcome?: number;
          details?: Array<{
            objection?: string;
            overcome?: boolean;
            rep_response?: string;
            better_response?: string | null;
          }>;
        };
      };
    }>(`/api/scoring/sessions/${sessionId}/scores`);
    if (res.error || !res.data) {
      setCoaching(null);
      return 'empty';
    }
    const next = coachingFromScoresPayload(res.data);
    setCoaching(next);
    if (isFinalScorePayload(res.data)) return 'ready';
    if (next?.status === 'pending' || next?.status === 'ready') return 'pending';
    return 'empty';
  }, [sessionId]);

  const triggerScore = useCallback(
    async (tick: number) => {
      const shouldPost = tick === 0 || tick === 3 || tick === 9 || tick === 19 || tick === 34;
      if (!shouldPost || scorePostedCountRef.current >= 6) return;
      scorePostedCountRef.current += 1;
      try {
        const res = await authFetch(`/api/scoring/sessions/${sessionId}/score`, { method: 'POST' });
        if (res.error) {
          scorePostedCountRef.current = Math.max(0, scorePostedCountRef.current - 1);
        }
      } catch {
        scorePostedCountRef.current = Math.max(0, scorePostedCountRef.current - 1);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    let cancelled = false;
    let ticks = 0;
    let emptyTicks = 0;
    let haveTranscript = false;
    let inFlight = false;
    let id: number | undefined;
    const maxTicks = 90;
    // A session with no transcript and no scores after ~20s is an old/unscored call, not a pending one.
    const maxEmptyTicks = 10;

    const stop = () => {
      if (id !== undefined) window.clearInterval(id);
      id = undefined;
    };

    const poll = async () => {
      const [gotTranscript, status] = await Promise.all([
        haveTranscript ? Promise.resolve(true) : fetchTranscript(),
        fetchScores(),
      ]);
      haveTranscript = gotTranscript;
      return status;
    };

    const tick = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        ticks += 1;
        const status = await poll();
        if (cancelled) return;
        emptyTicks = status === 'empty' && !haveTranscript ? emptyTicks + 1 : 0;
        if (status === 'ready' || ticks >= maxTicks || emptyTicks >= maxEmptyTicks) {
          stop();
          return;
        }
        void triggerScore(ticks);
      } finally {
        inFlight = false;
      }
    };

    void (async () => {
      try {
        const [, status] = await Promise.all([fetchSessionMeta(), poll()]);
        if (cancelled) return;
        if (status !== 'ready') {
          void triggerScore(0);
          id = window.setInterval(() => void tick(), 2000);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [fetchTranscript, fetchScores, fetchSessionMeta, triggerScore]);

  useEffect(() => {
    if (!sessionLoaded || coaching?.status !== 'ready') return;
    let cancelled = false;
    void (async () => {
      const href = await resolveCoachingPracticeHref(getToken, sessionMeta, coaching);
      if (!cancelled) setPracticeAgainHref(href);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionLoaded, sessionMeta, coaching, getToken]);

  const handlePracticeAgain = useCallback(async () => {
    setPracticeAgainBusy(true);
    try {
      const href =
        practiceAgainHref && practiceAgainHrefHasScenario(practiceAgainHref)
          ? practiceAgainHref
          : await resolveCoachingPracticeHref(getToken, sessionMeta, coaching);
      router.push(href);
    } finally {
      setPracticeAgainBusy(false);
    }
  }, [practiceAgainHref, getToken, sessionMeta, coaching, router]);

  const fullAnalysisHref = useMemo(
    () => `/training/${sessionId}/results?returnTo=${encodeURIComponent('/hatch/learn/history')}`,
    [sessionId],
  );

  return (
    <HatchLearnDashboardShell innerClassName="pt-7">
      <SessionReviewView
        backHref="/hatch/learn/history"
        fullAnalysisHref={fullAnalysisHref}
        messages={messages}
        durationSeconds={durationSeconds}
        isLoading={loading}
        transcriptLoadError={transcriptError}
        coaching={coaching}
        onPracticeAgain={handlePracticeAgain}
        practiceAgainBusy={practiceAgainBusy}
        practiceAgainReady={
          coaching?.status === 'ready' &&
          Boolean(practiceAgainHref && practiceAgainHrefHasScenario(practiceAgainHref))
        }
        recordingSlot={
          <CallRecordingReplay
            sessionId={sessionId}
            refreshKey={coaching?.status === 'ready' ? coaching.scores?.overall : undefined}
            hideWhenMissing
          />
        }
      />
    </HatchLearnDashboardShell>
  );
}
