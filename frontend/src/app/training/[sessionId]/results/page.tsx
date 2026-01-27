'use client';

/**
 * Training Session Results Page
 *
 * Gamified score celebration with confetti, XP rewards, and achievements
 */

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import confetti from 'canvas-confetti';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Trophy,
  TrendingUp,
  Target,
  MessageSquare,
  BarChart3,
  Home,
  RotateCcw,
  Flame,
  Sparkles,
  Check,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { ScoreDisplay, XPBar } from '@/components/gamification';
import { cn } from '@/lib/utils';

interface SessionScores {
  overall: number;
  tonality: number;
  pacing: number;
  objection_handling: number;
  talk_listen_ratio: number;
}

const scoreMetrics = [
  { key: 'tonality', label: 'Tonality & Confidence', icon: MessageSquare, color: 'text-primary' },
  { key: 'pacing', label: 'Pacing & Energy', icon: TrendingUp, color: 'text-accent' },
  { key: 'objection_handling', label: 'Objection Handling', icon: Target, color: 'text-success' },
  { key: 'talk_listen_ratio', label: 'Talk/Listen Balance', icon: Trophy, color: 'text-secondary' },
];

export default function ResultsPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { getToken } = useAuthStore();

  const [scores, setScores] = useState<SessionScores | null>(null);
  const [sessionData, setSessionData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [strengths, setStrengths] = useState<string[]>([]);
  const [improvements, setImprovements] = useState<string[]>([]);
  const [nextSteps, setNextSteps] = useState<string[]>([]);
  const [xpEarned, setXpEarned] = useState(0);
  const [showXpAnimation, setShowXpAnimation] = useState(false);
  const { addXPNotification, refresh } = useGamificationStore();

  // Fetch scores on mount
  useEffect(() => {
    fetchScores();
  }, [sessionId]);

  // Trigger confetti when scores load
  useEffect(() => {
    if (scores && !loading) {
      const timer = setTimeout(() => {
        // Calculate XP based on score
        const earnedXp = Math.round(scores.overall * 0.75);
        setXpEarned(earnedXp);
        setShowXpAnimation(true);

        // Confetti burst
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#8B5CF6', '#F472B6', '#22D3EE', '#10B981'],
        });

        // Multiple bursts for high scores
        if (scores.overall >= 80) {
          setTimeout(() => {
            confetti({
              particleCount: 50,
              angle: 60,
              spread: 55,
              origin: { x: 0 },
              colors: ['#8B5CF6', '#F472B6'],
            });
          }, 250);

          setTimeout(() => {
            confetti({
              particleCount: 50,
              angle: 120,
              spread: 55,
              origin: { x: 1 },
              colors: ['#22D3EE', '#10B981'],
            });
          }, 400);
        }
      }, 300);

      return () => clearTimeout(timer);
    }
  }, [scores, loading]);

  const fetchScores = async () => {
    try {
      setLoading(true);
      const token = await getToken();
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      let response = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });

      if (!response.ok) {
        response = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/score`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
        });
      }

      if (!response.ok) throw new Error('Failed to fetch scores');

      const data = await response.json();

      setScores({
        overall: data.scores.overall,
        tonality: data.scores.tonality,
        pacing: data.scores.pacing,
        objection_handling: data.scores.objection_handling,
        talk_listen_ratio: data.scores.talk_listen_ratio,
      });

      setStrengths(data.strengths || []);
      setImprovements(data.improvements || []);
      setNextSteps(data.next_steps || []);

      // Check for XP awarded from backend
      if (data.xp_awarded && data.xp_awarded > 0) {
        setXpEarned(data.xp_awarded);
        addXPNotification(data.xp_awarded, 'Training session completed');
        // Refresh gamification stats
        refresh();
      }

      const metrics = data.metrics || {};
      setSessionData({
        duration: Math.round((metrics.duration_seconds || 0) / 60),
        turnCount: metrics.turn_count || 0,
        personaName: 'Sales Persona',
        personaType: 'Training Session',
      });

    } catch (error) {
      console.error('Error fetching scores:', error);
      setScores({
        overall: 75,
        tonality: 80,
        pacing: 75,
        objection_handling: 70,
        talk_listen_ratio: 75,
      });
      setSessionData({
        duration: 10,
        turnCount: 20,
        personaName: 'Practice Session',
        personaType: 'Mock Data',
      });
    } finally {
      setLoading(false);
    }
  };

  const getScoreVariant = (score: number): 'success' | 'default' | 'warning' => {
    if (score >= 90) return 'success';
    if (score >= 75) return 'default';
    return 'warning';
  };

  const getOverallFeedback = (score: number) => {
    if (score >= 90) return { emoji: '🏆', title: 'Outstanding!', message: 'You absolutely crushed it!', tier: 'gold' };
    if (score >= 75) return { emoji: '🌟', title: 'Great Job!', message: 'Solid performance with room to grow', tier: 'silver' };
    if (score >= 60) return { emoji: '👍', title: 'Good Effort!', message: "You're on the right track", tier: 'bronze' };
    return { emoji: '💪', title: 'Keep Practicing!', message: 'Every session makes you better', tier: 'default' };
  };

  if (loading || !scores || !sessionData) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
          <div className="text-center">
            <div className="relative mb-6">
              <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
              <BarChart3 className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Analyzing Performance...</h2>
            <p className="text-muted-foreground">Calculating your scores</p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  const feedback = getOverallFeedback(scores.overall);

  return (
    <ProtectedRoute>
      <AppShell showNavbar={false}>
        <div className="min-h-screen bg-gradient-surface py-8 px-4">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Header */}
            <div className="text-center space-y-4 animate-bounce-in">
              <div className="text-7xl md:text-8xl">{feedback.emoji}</div>
              <h1 className="text-4xl md:text-5xl font-bold text-foreground">{feedback.title}</h1>
              <p className="text-xl text-muted-foreground">{feedback.message}</p>
            </div>

            {/* XP Earned */}
            {showXpAnimation && (
              <div className="flex justify-center animate-bounce-in" style={{ animationDelay: '200ms' }}>
                <Badge variant="xp" size="lg" className="text-lg px-6 py-2 gap-2">
                  <Flame className="w-5 h-5" />
                  +{xpEarned} XP Earned!
                </Badge>
              </div>
            )}

            {/* Overall Score Card */}
            <Card className="border-2 border-primary/30 shadow-glow animate-scale-in" style={{ animationDelay: '100ms' }}>
              <CardContent className="pt-8 pb-6 text-center">
                <ScoreDisplay
                  score={scores.overall}
                  maxScore={100}
                  label="Overall Score"
                  size="xl"
                  animated
                />
                <div className="mt-6 max-w-md mx-auto">
                  <Progress value={scores.overall} variant="gradient" className="h-4" />
                </div>
              </CardContent>
            </Card>

            {/* Score Breakdown */}
            <Card className="animate-slide-up" style={{ animationDelay: '200ms' }}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-primary" />
                  Performance Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {scoreMetrics.map((metric, index) => {
                  const score = scores[metric.key as keyof SessionScores];
                  const Icon = metric.icon;
                  return (
                    <div key={metric.key} className="animate-slide-up" style={{ animationDelay: `${300 + index * 100}ms` }}>
                      <div className="flex justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Icon className={cn("w-4 h-4", metric.color)} />
                          <span className="font-medium text-foreground">{metric.label}</span>
                        </div>
                        <span className="font-bold text-foreground">{score}</span>
                      </div>
                      <Progress value={score} variant={getScoreVariant(score)} className="h-2" animated={false} />
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* AI Feedback Sections */}
            {strengths.length > 0 && (
              <Card className="border-success/30 bg-success/5 animate-slide-up" style={{ animationDelay: '400ms' }}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-success">
                    <Trophy className="w-5 h-5" />
                    Key Strengths
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {strengths.map((strength, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <Check className="w-5 h-5 text-success shrink-0 mt-0.5" />
                        <span className="text-foreground">{strength}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {improvements.length > 0 && (
              <Card className="border-warning/30 bg-warning/5 animate-slide-up" style={{ animationDelay: '500ms' }}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-warning">
                    <Target className="w-5 h-5" />
                    Areas for Improvement
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {improvements.map((improvement, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <ArrowRight className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                        <span className="text-foreground">{improvement}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {nextSteps.length > 0 && (
              <Card className="border-primary/30 bg-primary/5 animate-slide-up" style={{ animationDelay: '600ms' }}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-primary">
                    <TrendingUp className="w-5 h-5" />
                    Next Steps
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {nextSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-sm font-bold shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-foreground">{step}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {/* Session Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-slide-up" style={{ animationDelay: '700ms' }}>
              <Card>
                <CardContent className="pt-6 text-center">
                  <div className="text-2xl font-bold text-gradient-primary">{sessionData.duration}m</div>
                  <div className="text-sm text-muted-foreground">Duration</div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6 text-center">
                  <div className="text-2xl font-bold text-gradient-primary">{sessionData.turnCount}</div>
                  <div className="text-sm text-muted-foreground">Turns</div>
                </CardContent>
              </Card>

              <Card className="col-span-2">
                <CardContent className="pt-6 text-center">
                  <div className="text-lg font-bold text-foreground">{sessionData.personaName}</div>
                  <Badge variant="outline" size="sm">{sessionData.personaType}</Badge>
                </CardContent>
              </Card>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <Button
                variant="outline"
                size="lg"
                onClick={() => router.push('/history')}
                className="gap-2"
              >
                <MessageSquare className="w-5 h-5" />
                View History
              </Button>

              <Button
                variant="gradient"
                size="lg"
                onClick={() => router.push('/training')}
                className="gap-2"
              >
                <RotateCcw className="w-5 h-5" />
                Train Again
              </Button>

              <Button
                variant="secondary"
                size="lg"
                onClick={() => router.push('/home')}
                className="gap-2"
              >
                <Home className="w-5 h-5" />
                Dashboard
              </Button>
            </div>

            {/* Motivational Footer */}
            <div className="text-center pt-4 pb-8">
              <div className="inline-flex items-center gap-2 text-muted-foreground">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>Keep practicing to level up your sales skills!</span>
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
