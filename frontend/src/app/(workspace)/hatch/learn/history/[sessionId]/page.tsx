'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  SessionReviewView,
  type SessionCoachingData,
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

export default function HatchLearnSessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { getToken } = useAuthStore();

  const [messages, setMessages] = useState<TranscriptLine[]>([]);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [coaching, setCoaching] = useState<SessionCoachingData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSessionDetails = useCallback(async () => {
    try {
      const token = await getToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      const [sessionRes, scoresRes] = await Promise.all([
        fetch(`${apiUrl}/api/training/sessions/${sessionId}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (sessionRes.ok) {
        const sessionData = await sessionRes.json();
        const raw = sessionData.transcript ?? [];
        setMessages(mapTranscriptEntries(raw));
        if (typeof sessionData.duration_seconds === 'number') {
          setDurationSeconds(sessionData.duration_seconds);
        }
      }

      if (scoresRes.ok) {
        const data = await scoresRes.json();
        if (data?.status === 'ready' && data?.scores) {
          setCoaching({
            status: 'ready',
            scores: data.scores.scores,
            strengths: data.scores.strengths ?? [],
            improvements: data.scores.improvements ?? [],
            next_steps: data.scores.next_steps ?? [],
          });
        } else if (data?.status === 'pending') {
          setCoaching({ status: 'pending' });
        } else {
          setCoaching(null);
        }
      } else {
        setCoaching(null);
      }
    } catch {
      setCoaching(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId, getToken]);

  useEffect(() => {
    fetchSessionDetails();
  }, [fetchSessionDetails]);

  const fullAnalysisHref = useMemo(
    () => `/training/${sessionId}/results?returnTo=${encodeURIComponent('/hatch/learn/history')}`,
    [sessionId],
  );

  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-24">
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
