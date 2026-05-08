'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ArrowLeft, MessageSquare, User, Bot, Trophy, TrendingUp, Target, Check, ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { ScoreDisplay } from '@/components/gamification';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

interface TranscriptEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export default function HatchLearnSessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { getToken } = useAuthStore();

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [scores, setScores] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchSessionDetails = useCallback(async () => {
    try {
      const token = await getToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      const transcriptResponse = await fetch(`${apiUrl}/api/training/sessions/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (transcriptResponse.ok) {
        const sessionData = await transcriptResponse.json();
        setTranscript(sessionData.transcript || []);
      }

      const scoresResponse = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (scoresResponse.ok) {
        const data = await scoresResponse.json();
        if (data?.status === 'ready' && data?.scores) setScores(data.scores);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId, getToken]);

  useEffect(() => {
    fetchSessionDetails();
  }, [fetchSessionDetails]);

  const formatTime = (timestamp: string) =>
    new Date(timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  const getScoreVariant = (score: number): 'success' | 'default' | 'warning' => {
    if (score >= 90) return 'success';
    if (score >= 75) return 'default';
    return 'warning';
  };

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-12">
        <RouteMorphLoading label="Loading feedback page" />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="pb-10">
      <div className="sn-dashboard-readable w-full">
        <div className="mb-6 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-5 md:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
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
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[color:var(--blue)]">Feedback</p>
                <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[color:var(--t1)] md:text-3xl">Session Review</h1>
                <p className="mt-1 text-sm text-[color:var(--t2)]">Review your transcript, metrics, and coaching notes.</p>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-xs text-[color:var(--t2)]">
              Session ID
              <span className="font-semibold text-[color:var(--t1)]">{sessionId.slice(0, 8)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Card className="border-[color:var(--line2)] bg-[color:var(--s3)]">
              <CardHeader className="border-b border-[color:var(--line)]">
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-[color:var(--blue)]" />
                  Conversation Transcript
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-[640px] overflow-y-auto p-4 md:p-5">
                {transcript.length === 0 ? (
                  <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-12 text-center text-[color:var(--t2)]">No transcript available for this session</div>
                ) : (
                  <div className="space-y-4">
                    {transcript.map((entry, idx) => (
                      <div key={idx} className={cn('flex gap-3', entry.role === 'user' && 'flex-row-reverse')}>
                        <div
                          className={cn(
                            'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full',
                            entry.role === 'user' ? 'bg-[color:var(--s2)] text-[color:var(--t1)] border border-[color:var(--line2)]' : 'bg-[color:var(--blue)]/20 text-[color:var(--blue)]',
                          )}
                        >
                          {entry.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                        </div>
                        <div className={cn('flex-1', entry.role === 'user' && 'text-right')}>
                          <div
                            className={cn(
                              'inline-block max-w-[min(85%,42rem)] rounded-xl border px-4 py-3',
                              entry.role === 'user'
                                ? 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]'
                                : 'border-[color:var(--blue)]/40 bg-[color:var(--blue)]/10 text-[color:var(--t1)]',
                            )}
                          >
                            <p className="break-words text-sm">{entry.content}</p>
                          </div>
                          <p className="mt-1 text-xs text-[color:var(--t3)]">{formatTime(entry.timestamp)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            {scores && (
              <>
                <Card className="border-[color:var(--blue)]/30 bg-[color:var(--s3)]">
                  <CardContent className="pt-6 text-center">
                    <ScoreDisplay score={scores.scores.overall} maxScore={100} label="Overall Score" size="lg" animated={false} />
                    <div className="mt-4">
                      <Progress value={scores.scores.overall} variant="gradient" className="h-3" animated={false} />
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-[color:var(--line2)] bg-[color:var(--s3)]">
                  <CardHeader>
                    <CardTitle className="text-lg">Performance Metrics</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {[
                      { label: 'Tonality', key: 'tonality', icon: MessageSquare },
                      { label: 'Pacing', key: 'pacing', icon: TrendingUp },
                      { label: 'Objections', key: 'objection_handling', icon: Target },
                      { label: 'Talk/Listen', key: 'talk_listen_ratio', icon: Trophy },
                    ].map((metric) => {
                      const score = scores.scores[metric.key];
                      const Icon = metric.icon;
                      return (
                        <div key={metric.key}>
                          <div className="mb-1 flex justify-between">
                            <span className="flex items-center gap-2 text-sm font-medium text-[color:var(--t1)]">
                              <Icon className="h-4 w-4 text-[color:var(--blue)]" />
                              {metric.label}
                            </span>
                            <span className="text-sm font-bold text-[color:var(--t1)]">{score}</span>
                          </div>
                          <Progress value={score} variant={getScoreVariant(score)} className="h-2" animated={false} />
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>

                {scores.strengths && scores.strengths.length > 0 && (
                  <Card className="border-success/30 bg-success/5">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-lg text-success">
                        <Trophy className="h-5 w-5" />
                        Strengths
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {scores.strengths.map((strength: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-2 text-sm">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                            <span className="text-[color:var(--t1)]">{strength}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {scores.improvements && scores.improvements.length > 0 && (
                  <Card className="border-warning/30 bg-warning/5">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-lg text-warning">
                        <Target className="h-5 w-5" />
                        Improvements
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {scores.improvements.map((improvement: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-2 text-sm">
                            <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                            <span className="text-[color:var(--t1)]">{improvement}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </>
            )}

            <div className="space-y-2 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-3">
              <Button className="w-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]" onClick={() => router.push(`/training/${sessionId}`)}>
                Train Again
              </Button>
              <Button variant="outline" className="w-full" onClick={() => router.push('/hatch/learn/history')}>
                View All Sessions
              </Button>
            </div>
          </div>
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}
