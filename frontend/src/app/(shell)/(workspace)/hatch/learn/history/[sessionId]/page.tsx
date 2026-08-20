'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  SessionReviewView,
  type SessionCoachingData,
  type ScoreBreakdown,
} from '@/components/training/SessionReviewView';
import type { TranscriptLine } from '@/components/training/SessionTranscriptView';

interface TranscriptEntry {
  role?: string;
  speaker?: string;
  content?: string;
  message?: string;
  text?: string;
  timestamp: string;
}

function mapTranscriptEntries(entries: TranscriptEntry[]): TranscriptLine[] {
  return entries
    .map((entry) => {
      const role = (entry.role ?? entry.speaker ?? '').toLowerCase();
      const text = (entry.content ?? entry.message ?? entry.text ?? '').trim();
      if (!text) return null;
      const speaker: 'user' | 'ai' = role === 'user' ? 'user' : 'ai';
      return { speaker, text, timestamp: entry.timestamp };
    })
    .filter((line): line is TranscriptLine => line != null);
}

function coachingFromScoresPayload(data: {
  status?: string;
  scores?: {
    scores?: ScoreBreakdown;
    strengths?: string[];
    improvements?: string[];
    next_steps?: string[];
    metrics?: Record<string, unknown>;
  };
}): SessionCoachingData | null {
  if (data?.status === 'ready' && data?.scores?.scores) {
    return {
      status: 'ready',
      scores: data.scores.scores,
      strengths: data.scores.strengths ?? [],
      improvements: data.scores.improvements ?? [],
      next_steps: data.scores.next_steps ?? [],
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
  const { getToken } = useAuthStore();

  const [messages, setMessages] = useState<TranscriptLine[]>([]);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [coaching, setCoaching] = useState<SessionCoachingData | null>(null);
  const [loading, setLoading] = useState(true);
  const scorePostedCountRef = useRef(0);

  const authHeaders = useCallback(async () => {
    const token = await getToken();
    return { Authorization: `Bearer ${token}` };
  }, [getToken]);

  const fetchTranscript = useCallback(async () => {
    const headers = await authHeaders();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    const res = await fetch(`${apiUrl}/api/training/sessions/${sessionId}/transcript`, { headers });
    if (!res.ok) return;
    const data = await res.json();
    const raw = (data.transcript ?? []) as TranscriptEntry[];
    setMessages(mapTranscriptEntries(raw));
    if (typeof data.duration_seconds === 'number' && data.duration_seconds > 0) {
      setDurationSeconds(data.duration_seconds);
    }
  }, [authHeaders, sessionId]);

  const fetchScores = useCallback(async (): Promise<'ready' | 'pending' | 'empty'> => {
    const headers = await authHeaders();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    const res = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, { headers });
    if (!res.ok) {
      setCoaching(null);
      return 'empty';
    }
    const data = await res.json();
    const next = coachingFromScoresPayload(data);
    setCoaching(next);
    if (isFinalScorePayload(data)) return 'ready';
    if (next?.status === 'pending' || next?.status === 'ready') return 'pending';
    return 'empty';
  }, [authHeaders, sessionId]);

  const triggerScore = useCallback(
    async (tick: number) => {
      const shouldPost = tick === 0 || tick === 3 || tick === 9 || tick === 19 || tick === 34;
      if (!shouldPost || scorePostedCountRef.current >= 6) return;
      scorePostedCountRef.current += 1;
      try {
        const headers = await authHeaders();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const res = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/score`, {
          method: 'POST',
          headers,
        });
        if (!res.ok) {
          scorePostedCountRef.current = Math.max(0, scorePostedCountRef.current - 1);
        }
      } catch {
        scorePostedCountRef.current = Math.max(0, scorePostedCountRef.current - 1);
      }
    },
    [authHeaders, sessionId],
  );

  useEffect(() => {
    let cancelled = false;
    let ticks = 0;
    const maxTicks = 90;

    const run = async (tick: number) => {
      await fetchTranscript();
      if (cancelled) return 'empty' as const;
      const status = await fetchScores();
      if (!cancelled && status !== 'ready') {
        void triggerScore(tick);
      }
      return status;
    };

    void (async () => {
      try {
        await run(0);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const id = window.setInterval(() => {
      if (cancelled) return;
      ticks += 1;
      if (ticks >= maxTicks) {
        window.clearInterval(id);
        return;
      }
      void (async () => {
        const status = await run(ticks);
        if (status === 'ready') {
          window.clearInterval(id);
        }
      })();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [fetchTranscript, fetchScores, triggerScore]);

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
        coaching={coaching}
        onPracticeAgain={() => router.push('/training#training-hub-practice')}
      />
    </HatchLearnDashboardShell>
  );
}
