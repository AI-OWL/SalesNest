'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Download, User, Bot, Clock3, MessageSquareText } from 'lucide-react';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeTranscriptMessages } from '@/features/training/normalizeTranscript';
import type { TranscriptLine } from '@/components/training/SessionTranscriptView';

interface TranscriptData {
  session_id: string;
  transcript: TranscriptLine[];
  duration_seconds: number;
  created_at: string;
}

export default function HatchLearnTranscriptPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;

  const [transcript, setTranscript] = useState<TranscriptData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTranscript = async () => {
      if (!sessionId) {
        setError('No session ID provided');
        setIsLoading(false);
        return;
      }
      try {
        const res = await authFetch<{
          session_id?: string;
          transcript?: unknown[];
          duration_seconds?: number;
          created_at?: string;
        }>(`/api/training/sessions/${sessionId}/transcript`);
        let lines = normalizeTranscriptMessages(res.data?.transcript);
        let duration = typeof res.data?.duration_seconds === 'number' ? res.data.duration_seconds : 0;
        if (!lines.length) {
          const detail = await authFetch<{
            transcript?: unknown[];
            duration_seconds?: number;
            completed_at?: string;
          }>(`/api/scoring/sessions/${sessionId}/detail`);
          lines = normalizeTranscriptMessages(detail.data?.transcript);
          if (typeof detail.data?.duration_seconds === 'number') {
            duration = detail.data.duration_seconds;
          }
        }
        if (res.error && !lines.length) {
          throw new Error(res.error);
        }
        setTranscript({
          session_id: res.data?.session_id || sessionId,
          transcript: lines,
          duration_seconds: duration,
          created_at: res.data?.created_at || new Date().toISOString(),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load transcript');
      } finally {
        setIsLoading(false);
      }
    };
    fetchTranscript();
  }, [sessionId]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatTimestamp = (timestamp: string) => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return timestamp;
    }
  };

  const hasTranscript = Boolean(
    transcript?.transcript?.some((msg) => typeof msg.text === 'string' && msg.text.trim().length > 0),
  );

  const handleDownload = () => {
    if (!transcript || !hasTranscript) return;
    const content = transcript.transcript
      .map((msg) => `[${formatTimestamp(msg.timestamp)}] ${msg.speaker === 'user' ? 'You' : 'Hatch'}: ${msg.text}`)
      .join('\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript-${sessionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-12">
        <RouteMorphLoading label="Loading replay page" />
      </HatchLearnDashboardShell>
    );
  }

  if (error || !transcript) {
    return (
      <HatchLearnDashboardShell innerClassName="py-12">
        <div className="mx-auto max-w-md rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-8 text-center shadow-lg">
          <div className="mb-4 text-5xl text-[color:var(--warning)]">⚠️</div>
          <h2 className="mb-4 text-2xl font-bold text-[color:var(--t1)]">Transcript Not Available</h2>
          <p className="mb-6 text-[color:var(--t2)]">{error || 'Transcript not found'}</p>
          <Button onClick={() => router.push('/hatch/learn/history')} className="bg-[color:var(--blue)] hover:bg-[color:var(--blue-h)] text-white">
            Back to History
          </Button>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="pb-10 pt-7">
      <div className="sn-dashboard-readable w-full">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/hatch/learn/history')}
              className="h-10 w-10 shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:bg-[color:var(--s1)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[color:var(--blue)]">Replay</p>
              <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[color:var(--t1)] md:text-3xl">Conversation Transcript</h1>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-xs text-[color:var(--t2)]">
                <Clock3 className="h-3.5 w-3.5 text-[color:var(--blue)]" />
                Session Duration: {formatTime(transcript.duration_seconds)}
              </div>
            </div>
          </div>
          <Button
            onClick={handleDownload}
            disabled={!hasTranscript}
            title={hasTranscript ? 'Download transcript' : 'No transcript available for this session'}
            className="bg-[color:var(--blue)] hover:bg-[color:var(--blue-h)] text-white disabled:opacity-45"
          >
            <Download className="mr-2 h-4 w-4" />
            Download Transcript
          </Button>
        </div>

        <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 md:p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-[color:var(--line)] pb-3">
            <MessageSquareText className="h-4 w-4 text-[color:var(--blue)]" />
            <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[color:var(--t2)]">Call Messages</p>
          </div>
          <div className="space-y-4">
            {!hasTranscript ? (
              <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-16 text-center">
                <h3 className="mb-2 text-xl font-semibold text-[color:var(--t1)]">No Transcript Available</h3>
                <p className="text-[color:var(--t2)]">The conversation transcript is not available for this session.</p>
              </div>
            ) : (
              transcript.transcript.map((message, index) => (
                <div key={index} className={`flex gap-4 ${message.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {message.speaker === 'ai' && (
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]">
                      <Bot className="h-5 w-5 text-white" />
                    </div>
                  )}
                  <div className={`max-w-[min(78%,42rem)] rounded-2xl border p-4 shadow-sm ${message.speaker === 'user' ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white' : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]'}`}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className={`text-xs font-semibold uppercase tracking-wide ${message.speaker === 'user' ? 'text-white/80' : 'text-[color:var(--t2)]'}`}>
                        {message.speaker === 'user' ? 'You' : 'Hatch Persona'}
                      </span>
                      <span className={`text-xs ${message.speaker === 'user' ? 'text-white/70' : 'text-[color:var(--t2)]'}`}>
                        {formatTimestamp(message.timestamp)}
                      </span>
                    </div>
                    <p className="break-words text-sm leading-relaxed">{message.text}</p>
                  </div>
                  {message.speaker === 'user' && (
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] border border-[color:var(--line2)]">
                      <User className="h-5 w-5 text-[color:var(--t1)]" />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}
