'use client';

/**
 * Session History Page
 *
 * Gamified history view with session cards and stats
 */

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Calendar,
  Clock,
  Eye,
  TrendingUp,
  Target,
  Zap,
  History,
  Sparkles,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

interface TrainingSession {
  id: string;
  persona_id: string;
  status: string;
  started_at: string;
  ended_at?: string;
  duration_seconds?: number;
  overall_score?: number;
}

export default function HistoryPage() {
  const router = useRouter();
  const { getToken } = useAuthStore();
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = useCallback(async () => {
    try {
      const token = await getToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const response = await fetch(`${apiUrl}/api/training/sessions`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      }
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds) return 'N/A';
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m`;
  };

  const getScoreBadge = (score?: number): { text: string; variant: 'success' | 'default' | 'secondary' | 'outline' | 'warning' } => {
    if (!score) return { text: 'Pending', variant: 'outline' };
    if (score >= 90) return { text: 'Excellent', variant: 'success' };
    if (score >= 75) return { text: 'Good', variant: 'default' };
    if (score >= 60) return { text: 'Fair', variant: 'warning' };
    return { text: 'Needs Work', variant: 'secondary' };
  };

  // Calculate stats
  const completedSessions = sessions.filter(s => s.overall_score);
  const averageScore = completedSessions.length > 0
    ? Math.round(completedSessions.reduce((sum, s) => sum + (s.overall_score || 0), 0) / completedSessions.length)
    : 0;
  const bestScore = Math.max(...completedSessions.map(s => s.overall_score || 0), 0);

  if (loading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="min-h-screen  flex items-center justify-center">
            <div className="text-center">
              <div className="relative mb-6">
                <div className="w-20 h-20 border-4 border-emerald-500/30 rounded-full animate-spin border-t-emerald-500 mx-auto" />
                <History className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Loading History...</h2>
              <p className="text-muted-foreground">Fetching your training sessions</p>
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
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 bg-gradient-success rounded-xl flex items-center justify-center shadow-glow-success">
                  <History className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-foreground">Training History</h1>
                  <p className="text-muted-foreground">Review your past sessions and track your progress</p>
                </div>
              </div>
            </div>

            {/* Stats Summary */}
            {sessions.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                <Card variant="interactive">
                  <CardContent className="pt-6 text-center">
                    <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <Target className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-3xl font-bold text-gradient-primary">{sessions.length}</div>
                    <div className="text-sm text-muted-foreground">Total Sessions</div>
                  </CardContent>
                </Card>

                <Card variant="interactive">
                  <CardContent className="pt-6 text-center">
                    <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <TrendingUp className="w-5 h-5 text-accent" />
                    </div>
                    <div className="text-3xl font-bold text-gradient-primary">{averageScore}</div>
                    <div className="text-sm text-muted-foreground">Average Score</div>
                  </CardContent>
                </Card>

                <Card variant="interactive">
                  <CardContent className="pt-6 text-center">
                    <div className="w-10 h-10 bg-success/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                      <Sparkles className="w-5 h-5 text-success" />
                    </div>
                    <div className="text-3xl font-bold text-gradient-primary">{bestScore}</div>
                    <div className="text-sm text-muted-foreground">Best Score</div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Sessions List */}
            {sessions.length === 0 ? (
              <Card className="text-center">
                <CardContent className="py-16">
                  <div className="w-20 h-20 bg-surface rounded-full flex items-center justify-center mx-auto mb-4">
                    <History className="w-10 h-10 text-muted-foreground" />
                  </div>
                  <h3 className="text-2xl font-bold text-foreground mb-2">No sessions yet</h3>
                  <p className="text-muted-foreground mb-6">Start your first training session to see it here!</p>
                  <Button variant="gradient" onClick={() => router.push('/training')}>
                    <Zap className="w-5 h-5 mr-2" />
                    Start Training
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {sessions.map((session, index) => {
                  const scoreBadge = getScoreBadge(session.overall_score);

                  return (
                    <Card
                      key={session.id}
                      variant="interactive"
                      className="animate-slide-up"
                      style={{ animationDelay: `${index * 50}ms` }}
                      onClick={() => router.push(`/history/${session.id}`)}
                    >
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          {/* Left: Session Info */}
                          <div className="flex items-center gap-4 flex-1">
                            <Avatar className="w-12 h-12 border-2 border-border">
                              <AvatarFallback className="bg-cyan-700 text-white font-bold">
                                AI
                              </AvatarFallback>
                            </Avatar>

                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-1 flex-wrap">
                                <h3 className="font-semibold text-lg text-foreground">Training Session</h3>
                                <Badge variant={scoreBadge.variant}>{scoreBadge.text}</Badge>
                                {session.status === 'in_progress' && (
                                  <Badge variant="accent">In Progress</Badge>
                                )}
                              </div>

                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  {formatDate(session.started_at)}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="w-4 h-4" />
                                  {formatDuration(session.duration_seconds)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Right: Score */}
                          <div className="flex items-center gap-6">
                            {session.overall_score !== undefined && (
                              <div className="text-center">
                                <div className="text-4xl font-bold text-gradient-primary">
                                  {session.overall_score}
                                </div>
                                <div className="text-xs text-muted-foreground">Score</div>
                              </div>
                            )}

                            <Button variant="outline" size="sm" className="gap-2">
                              <Eye className="w-4 h-4" />
                              View
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* CTA */}
            {sessions.length > 0 && (
              <div className="mt-8 text-center">
                <Button variant="gradient" size="lg" onClick={() => router.push('/training')}>
                  <Zap className="w-5 h-5 mr-2" />
                  Start New Training
                </Button>
              </div>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
