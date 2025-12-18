'use client';

/**
 * SalesNest Home Page
 *
 * Landing page with navigation to all features - Gamified Duolingo-style
 */

import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Zap,
  History,
  Users,
  MessageSquare,
  Trophy,
  Target,
  Flame,
  Star,
  ArrowRight,
  Sparkles,
  TrendingUp,
  BarChart3,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { XPBar, StreakBadge, LevelBadge, ScoreDisplay } from '@/components/gamification';
import { useGamificationStore } from '@/store/gamificationStore';
import { useAuthStore } from '@/store/authStore';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function Home() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { summary, leaderboard, initialized, loading, initialize } = useGamificationStore();

  // Ensure gamification is initialized when user is available
  // Note: AppShell also initializes, but this ensures it happens on home page too
  useEffect(() => {
    if (user && !initialized && !loading) {
      initialize().catch(err => {
        console.error('Failed to initialize gamification:', err);
      });
    }
  }, [user, initialized, loading, initialize]);

  // Calculate rank from leaderboard
  const userRankEntry = leaderboard.find(entry => entry.user_id === user?.id);
  const calculatedRank = userRankEntry?.rank || (leaderboard.length > 0 && userRankEntry 
    ? leaderboard.findIndex(entry => entry.user_id === user?.id) + 1 
    : null);

  // Use real data from gamification store - all from backend
  const userStats = {
    level: summary?.level ?? 1,
    currentXP: summary?.xp_in_level ?? 0,
    maxXP: summary?.xp_to_next ?? 100,
    totalXP: summary?.xp_total ?? 0,
    streak: summary?.streak_current ?? 0,
    totalSessions: summary?.total_sessions ?? 0,
    avgScore: summary?.average_score ?? 0,
    bestScore: summary?.best_score ?? 0,
    rank: summary?.rank ?? calculatedRank ?? null,
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gradient-surface">
          {/* Hero Section */}
          <section className="container mx-auto px-4 py-12">
            <div className="max-w-4xl mx-auto text-center">
              {/* Welcome Badge */}
              <div className="inline-flex items-center gap-2 bg-surface rounded-full px-4 py-2 mb-6 animate-bounce-in">
                <Sparkles className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Your Sales Journey Awaits</span>
              </div>

              <h1 className="text-5xl md:text-6xl font-bold mb-4">
                <span className="text-foreground">Master Sales with </span>
                <span className="text-gradient-primary">AI Practice</span>
              </h1>

              <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
                Train with realistic AI personas, track your progress, and climb the leaderboard.
                Every conversation makes you better.
              </p>

              {/* Quick Stats Row */}
              {loading ? (
                <div className="flex flex-wrap items-center justify-center gap-4 mb-8">
                  <Skeleton className="h-10 w-24 rounded-full" />
                  <Skeleton className="h-10 w-32 rounded-full" />
                  <Skeleton className="h-10 w-28 rounded-full" />
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-4 mb-8">
                  <StreakBadge days={userStats.streak} size="lg" />
                  <LevelBadge level={userStats.level} size="lg" showLabel />
                  {userStats.rank && userStats.rank > 0 ? (
                    <div className="bg-surface rounded-full px-4 py-2 flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-warning" />
                      <span className="font-bold text-foreground">Rank #{userStats.rank}</span>
                    </div>
                  ) : (
                    <div className="bg-surface rounded-full px-4 py-2 flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-muted-foreground" />
                      <span className="font-bold text-muted-foreground">No rank yet</span>
                    </div>
                  )}
                </div>
              )}

              {/* XP Progress */}
              <div className="max-w-md mx-auto mb-10">
                {loading ? (
                  <Skeleton className="h-16 w-full rounded-lg" />
                ) : (
                  <XPBar
                    currentXP={userStats.currentXP}
                    maxXP={userStats.maxXP}
                    level={userStats.level}
                    size="lg"
                  />
                )}
              </div>

              {/* CTA Button */}
              <Button
                size="xl"
                variant="gradient"
                onClick={() => router.push('/training')}
                className="group"
              >
                <Zap className="w-6 h-6 mr-2" />
                Start Training
                <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          </section>

          {/* Stats Cards */}
          <section className="container mx-auto px-4 pb-12">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl mx-auto">
              <Card variant="interactive" className="text-center p-6">
                <div className="flex items-center justify-center w-12 h-12 bg-primary/10 rounded-xl mx-auto mb-3">
                  <MessageSquare className="w-6 h-6 text-primary" />
                </div>
                {loading ? (
                  <Skeleton className="h-12 w-24 mx-auto" />
                ) : (
                  <ScoreDisplay score={userStats.totalSessions} label="Sessions" size="lg" animated={false} />
                )}
              </Card>

              <Card variant="interactive" className="text-center p-6">
                <div className="flex items-center justify-center w-12 h-12 bg-success/10 rounded-xl mx-auto mb-3">
                  <Target className="w-6 h-6 text-success" />
                </div>
                {loading ? (
                  <Skeleton className="h-12 w-24 mx-auto" />
                ) : (
                  <ScoreDisplay score={userStats.avgScore} label="Avg Score" size="lg" animated={false} showPercentage />
                )}
              </Card>

              <Card variant="interactive" className="text-center p-6">
                <div className="flex items-center justify-center w-12 h-12 bg-secondary/10 rounded-xl mx-auto mb-3">
                  <TrendingUp className="w-6 h-6 text-secondary" />
                </div>
                {loading ? (
                  <Skeleton className="h-12 w-24 mx-auto" />
                ) : (
                  <div className="text-center">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total XP</span>
                    <p className="text-3xl font-bold text-gradient-primary">{userStats.totalXP.toLocaleString()}</p>
                  </div>
                )}
              </Card>
            </div>
          </section>

          {/* Feature Cards */}
          <section className="container mx-auto px-4 pb-16">
            <h2 className="text-2xl font-bold text-center text-foreground mb-8">
              Choose Your Path
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
              {/* Voice Training */}
              <Card
                variant="interactive"
                onClick={() => router.push('/training')}
              >
                <CardHeader>
                  <div className="w-14 h-14 bg-gradient-primary rounded-2xl flex items-center justify-center mb-4 shadow-glow">
                    <MessageSquare className="w-7 h-7 text-white" />
                  </div>
                  <CardTitle className="text-xl">Voice Training</CardTitle>
                  <CardDescription>
                    Practice with AI buyer personas in real-time voice conversations
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">+50 XP per session</span>
                    <ArrowRight className="w-5 h-5 text-primary" />
                  </div>
                </CardContent>
              </Card>

              {/* Skill Heatmap */}
              <Card
                variant="interactive"
                onClick={() => router.push('/heatmap')}
              >
                <CardHeader>
                  <div className="w-14 h-14 bg-gradient-to-br from-primary to-accent rounded-2xl flex items-center justify-center mb-4 shadow-glow">
                    <BarChart3 className="w-7 h-7 text-white" />
                  </div>
                  <CardTitle className="text-xl">Skill Heatmap</CardTitle>
                  <CardDescription>
                    Visualize strengths and weaknesses across all skills
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Track progress</span>
                    <ArrowRight className="w-5 h-5 text-primary" />
                  </div>
                </CardContent>
              </Card>

              {/* Session History */}
              <Card
                variant="interactive"
                onClick={() => router.push('/history')}
              >
                <CardHeader>
                  <div className="w-14 h-14 bg-gradient-success rounded-2xl flex items-center justify-center mb-4">
                    <History className="w-7 h-7 text-white" />
                  </div>
                  <CardTitle className="text-xl">Training History</CardTitle>
                  <CardDescription>
                    Review past sessions, transcripts, and performance scores
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">{userStats.totalSessions} sessions logged</span>
                    <ArrowRight className="w-5 h-5 text-primary" />
                  </div>
                </CardContent>
              </Card>

              {/* Team Dashboard */}
              <Card
                variant="interactive"
                onClick={() => router.push('/dashboard')}
              >
                <CardHeader>
                  <div className="w-14 h-14 bg-gradient-warm rounded-2xl flex items-center justify-center mb-4 shadow-glow-streak">
                    <Trophy className="w-7 h-7 text-white" />
                  </div>
                  <CardTitle className="text-xl">Leaderboard</CardTitle>
                  <CardDescription>
                    See team rankings and compete with colleagues
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">
                      {userStats.rank ? `You're #${userStats.rank}` : 'View rankings'}
                    </span>
                    <ArrowRight className="w-5 h-5 text-primary" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* How It Works */}
          <section className="container mx-auto px-4 pb-16">
            <h2 className="text-2xl font-bold text-center text-foreground mb-12">
              How It Works
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-8 max-w-5xl mx-auto">
              {[
                { step: 1, title: "Choose a Persona", desc: "Select from 6 DISC-based buyer personalities", color: "bg-primary" },
                { step: 2, title: "Start Conversation", desc: "Practice your pitch in a real-time voice call", color: "bg-secondary" },
                { step: 3, title: "Get Scored", desc: "AI analyzes your performance across 4 dimensions", color: "bg-accent" },
                { step: 4, title: "Level Up", desc: "Earn XP, badges, and climb the leaderboard", color: "bg-success" },
              ].map((item, index) => (
                <div key={item.step} className="text-center animate-slide-up" style={{ animationDelay: `${index * 100}ms` }}>
                  <div className={`w-16 h-16 ${item.color} text-white rounded-2xl flex items-center justify-center text-2xl font-bold mx-auto mb-4 shadow-elevated`}>
                    {item.step}
                  </div>
                  <h3 className="font-bold text-lg mb-2 text-foreground">{item.title}</h3>
                  <p className="text-muted-foreground text-sm">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* CTA Section */}
          <section className="container mx-auto px-4 pb-16">
            <div className="max-w-4xl mx-auto bg-gradient-primary rounded-3xl p-12 text-center text-white shadow-glow">
              <div className="flex items-center justify-center gap-2 mb-4">
                <Flame className="w-8 h-8 animate-streak-flame" />
                <span className="text-lg font-semibold opacity-90">Keep your streak alive!</span>
              </div>

              <h2 className="text-4xl font-bold mb-4">
                Ready to Level Up?
              </h2>
              <p className="text-xl mb-8 opacity-90">
                Complete a training session today and earn bonus XP
              </p>

              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button
                  size="lg"
                  onClick={() => router.push('/training')}
                  className="bg-white text-primary hover:bg-white/90 shadow-elevated"
                >
                  <Zap className="w-5 h-5 mr-2" />
                  Start Training
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => router.push('/dashboard')}
                  className="border-2 border-white text-white hover:bg-white/10 bg-transparent"
                >
                  <Trophy className="w-5 h-5 mr-2" />
                  View Leaderboard
                </Button>
              </div>
            </div>
          </section>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
