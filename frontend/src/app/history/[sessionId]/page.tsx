'use client';

/**
 * Session Detail Page
 *
 * Shows full transcript and detailed scores for a single session
 */

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  ArrowLeft,
  MessageSquare,
  User,
  Bot,
  Trophy,
  TrendingUp,
  Target,
  Check,
  ArrowRight,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { ScoreDisplay } from '@/components/gamification';
import { cn } from '@/lib/utils';

interface TranscriptEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export default function SessionDetailPage() {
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

      // Fetch transcript
      const transcriptResponse = await fetch(
        `${apiUrl}/api/training/sessions/${sessionId}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      if (transcriptResponse.ok) {
        const sessionData = await transcriptResponse.json();
        setTranscript(sessionData.transcript || []);
      }

      // Fetch scores
      const scoresResponse = await fetch(
        `${apiUrl}/api/scoring/sessions/${sessionId}/scores`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      if (scoresResponse.ok) {
        const data = await scoresResponse.json();
        if (data?.status === 'ready' && data?.scores) {
          setScores(data.scores);
        }
      }
    } catch (error) {
      console.error('Error fetching session details:', error);
    } finally {
      setLoading(false);
    }
  }, [sessionId, getToken]);

  useEffect(() => {
    fetchSessionDetails();
  }, [fetchSessionDetails]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getScoreVariant = (score: number): 'success' | 'default' | 'warning' => {
    if (score >= 90) return 'success';
    if (score >= 75) return 'default';
    return 'warning';
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="min-h-screen  flex items-center justify-center">
            <div className="text-center">
              <div className="relative mb-6">
                <div className="w-20 h-20 border-4 border-emerald-500/30 rounded-full animate-spin border-t-emerald-500 mx-auto" />
                <MessageSquare className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Loading Session...</h2>
              <p className="text-muted-foreground">Fetching transcript and scores</p>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen ">
          <div className="container mx-auto px-4 py-8">
            {/* Header */}
            <div className="mb-6 flex items-center gap-4">
              <Button variant="outline" onClick={() => router.push('/history')}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
              <div>
                <h1 className="text-3xl font-bold text-foreground">Session Details</h1>
                <p className="text-muted-foreground">Review your conversation and performance</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: Transcript */}
              <div className="lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageSquare className="w-5 h-5 text-primary" />
                      Conversation Transcript
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="max-h-[600px] overflow-y-auto">
                    {transcript.length === 0 ? (
                      <div className="text-center py-12">
                        <div className="w-16 h-16 bg-surface rounded-full flex items-center justify-center mx-auto mb-4">
                          <MessageSquare className="w-8 h-8 text-muted-foreground" />
                        </div>
                        <p className="text-muted-foreground">No transcript available for this session</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {transcript.map((entry, idx) => (
                          <div
                            key={idx}
                            className={cn(
                              "flex gap-3",
                              entry.role === 'user' && "flex-row-reverse"
                            )}
                          >
                            <div
                              className={cn(
                                "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
                                entry.role === 'user'
                                  ? "bg-accent/20 text-accent"
                                  : "bg-primary/20 text-primary"
                              )}
                            >
                              {entry.role === 'user' ? (
                                <User className="w-4 h-4" />
                              ) : (
                                <Bot className="w-4 h-4" />
                              )}
                            </div>

                            <div className={cn("flex-1", entry.role === 'user' && "text-right")}>
                              <div
                                className={cn(
                                  "inline-block rounded-xl px-4 py-3 max-w-[85%]",
                                  entry.role === 'user'
                                    ? "bg-accent/10 text-foreground"
                                    : "bg-surface text-foreground"
                                )}
                              >
                                <p className="text-sm">{entry.content}</p>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                {formatTime(entry.timestamp)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Right: Scores */}
              <div className="space-y-4">
                {scores && (
                  <>
                    {/* Overall Score */}
                    <Card className="border-primary/30 shadow-glow">
                      <CardContent className="pt-6 text-center">
                        <ScoreDisplay
                          score={scores.scores.overall}
                          maxScore={100}
                          label="Overall Score"
                          size="lg"
                          animated={false}
                        />
                        <div className="mt-4">
                          <Progress value={scores.scores.overall} variant="gradient" className="h-3" animated={false} />
                        </div>
                      </CardContent>
                    </Card>

                    {/* Score Breakdown */}
                    <Card>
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
                              <div className="flex justify-between mb-1">
                                <span className="text-sm font-medium text-foreground flex items-center gap-2">
                                  <Icon className="w-4 h-4 text-primary" />
                                  {metric.label}
                                </span>
                                <span className="text-sm font-bold text-foreground">{score}</span>
                              </div>
                              <Progress value={score} variant={getScoreVariant(score)} className="h-2" animated={false} />
                            </div>
                          );
                        })}
                      </CardContent>
                    </Card>

                    {/* Strengths */}
                    {scores.strengths && scores.strengths.length > 0 && (
                      <Card className="border-success/30 bg-success/5">
                        <CardHeader>
                          <CardTitle className="text-success flex items-center gap-2 text-lg">
                            <Trophy className="w-5 h-5" />
                            Strengths
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ul className="space-y-2">
                            {scores.strengths.map((strength: string, idx: number) => (
                              <li key={idx} className="flex items-start gap-2 text-sm">
                                <Check className="w-4 h-4 text-success shrink-0 mt-0.5" />
                                <span className="text-foreground">{strength}</span>
                              </li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}

                    {/* Improvements */}
                    {scores.improvements && scores.improvements.length > 0 && (
                      <Card className="border-warning/30 bg-warning/5">
                        <CardHeader>
                          <CardTitle className="text-warning flex items-center gap-2 text-lg">
                            <Target className="w-5 h-5" />
                            Improvements
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ul className="space-y-2">
                            {scores.improvements.map((improvement: string, idx: number) => (
                              <li key={idx} className="flex items-start gap-2 text-sm">
                                <ArrowRight className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                                <span className="text-foreground">{improvement}</span>
                              </li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}
                  </>
                )}

                {/* Action Buttons */}
                <div className="space-y-2">
                  <Button
                    variant="gradient"
                    className="w-full"
                    onClick={() => router.push('/training')}
                  >
                    Train Again
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => router.push('/history')}
                  >
                    View All Sessions
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
