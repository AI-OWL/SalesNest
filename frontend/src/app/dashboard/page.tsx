'use client';

/**
 * Team Dashboard / Leaderboard Page
 *
 * Gamified leaderboard with rankings, stats, and competition
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Trophy,
  TrendingUp,
  Target,
  Zap,
  Users,
  Flame,
  Crown,
  Medal,
  Award,
  Sparkles,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { LeaderboardRow, ScoreDisplay } from '@/components/gamification';
import { cn } from '@/lib/utils';

interface TeamMember {
  id: string;
  name: string;
  total_sessions: number;
  average_score: number;
  best_score: number;
  rank: number;
  previousRank?: number;
  streak?: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const currentUserId = '3'; // Mock current user

  useEffect(() => {
    // Mock data
    setTeamMembers([
      { id: '1', name: 'Sarah Johnson', total_sessions: 15, average_score: 87, best_score: 94, rank: 1, previousRank: 2, streak: 12 },
      { id: '2', name: 'Mike Chen', total_sessions: 12, average_score: 82, best_score: 91, rank: 2, previousRank: 1, streak: 5 },
      { id: '3', name: 'Alex Rodriguez', total_sessions: 18, average_score: 79, best_score: 88, rank: 3, previousRank: 4, streak: 7 },
      { id: '4', name: 'Jamie Taylor', total_sessions: 9, average_score: 75, best_score: 83, rank: 4, previousRank: 3, streak: 2 },
      { id: '5', name: 'Chris Park', total_sessions: 7, average_score: 71, best_score: 79, rank: 5, previousRank: 5, streak: 0 },
    ]);
    setLoading(false);
  }, []);

  // Calculate team stats
  const teamStats = {
    totalMembers: teamMembers.length,
    totalSessions: teamMembers.reduce((sum, m) => sum + m.total_sessions, 0),
    teamAverage: Math.round(teamMembers.reduce((sum, m) => sum + m.average_score, 0) / (teamMembers.length || 1)),
    highestScore: Math.max(...teamMembers.map(m => m.best_score), 0),
  };

  // Get current user's rank
  const currentUser = teamMembers.find(m => m.id === currentUserId);

  if (loading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
            <div className="text-center">
              <div className="relative mb-6">
                <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
                <Trophy className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Loading Leaderboard...</h2>
              <p className="text-muted-foreground">Fetching team rankings</p>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gradient-surface">
          <div className="container mx-auto px-4 py-8">
            {/* Header */}
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 bg-gradient-warm rounded-xl flex items-center justify-center shadow-glow-streak">
                  <Trophy className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-foreground">Leaderboard</h1>
                  <p className="text-muted-foreground">Compete with your team and climb the ranks!</p>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
              <Button
                variant="gradient"
                size="lg"
                onClick={() => router.push('/training')}
                className="gap-2"
              >
                <Zap className="w-5 h-5" />
                Start Training
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => router.push('/history')}
                className="gap-2"
              >
                <TrendingUp className="w-5 h-5" />
                My History
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => router.push('/')}
                className="gap-2"
              >
                <Target className="w-5 h-5" />
                Dashboard
              </Button>
            </div>

            {/* Team Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <Card variant="interactive">
                <CardContent className="pt-6 text-center">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                    <Users className="w-5 h-5 text-primary" />
                  </div>
                  <div className="text-3xl font-bold text-gradient-primary">{teamStats.totalMembers}</div>
                  <div className="text-sm text-muted-foreground">Team Members</div>
                </CardContent>
              </Card>

              <Card variant="interactive">
                <CardContent className="pt-6 text-center">
                  <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                    <Target className="w-5 h-5 text-accent" />
                  </div>
                  <div className="text-3xl font-bold text-gradient-primary">{teamStats.totalSessions}</div>
                  <div className="text-sm text-muted-foreground">Total Sessions</div>
                </CardContent>
              </Card>

              <Card variant="interactive">
                <CardContent className="pt-6 text-center">
                  <div className="w-10 h-10 bg-success/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                    <TrendingUp className="w-5 h-5 text-success" />
                  </div>
                  <div className="text-3xl font-bold text-gradient-primary">{teamStats.teamAverage}</div>
                  <div className="text-sm text-muted-foreground">Team Average</div>
                </CardContent>
              </Card>

              <Card variant="interactive">
                <CardContent className="pt-6 text-center">
                  <div className="w-10 h-10 bg-warning/10 rounded-xl flex items-center justify-center mx-auto mb-2">
                    <Crown className="w-5 h-5 text-warning" />
                  </div>
                  <div className="text-3xl font-bold text-gradient-primary">{teamStats.highestScore}</div>
                  <div className="text-sm text-muted-foreground">Highest Score</div>
                </CardContent>
              </Card>
            </div>

            {/* Your Position Card (if not in top 3) */}
            {currentUser && currentUser.rank > 3 && (
              <Card className="mb-6 border-primary/30 bg-primary/5">
                <CardContent className="py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <Badge variant="xp" size="lg">Your Position</Badge>
                      <span className="text-lg font-semibold text-foreground">
                        You&apos;re ranked #{currentUser.rank}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <span>{currentUser.average_score} avg score</span>
                      <span>•</span>
                      <span>{currentUser.total_sessions} sessions</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Top 3 Podium */}
            <div className="mb-8">
              <h2 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                Top Performers
              </h2>
              <div className="grid grid-cols-3 gap-4">
                {/* Second Place */}
                <Card className="mt-8 border-level-silver/50 bg-level-silver/5">
                  <CardContent className="pt-6 text-center">
                    <div className="w-16 h-16 bg-level-silver rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg">
                      <Medal className="w-8 h-8 text-gray-700" />
                    </div>
                    <Badge variant="silver" className="mb-2">2nd Place</Badge>
                    <h3 className="font-bold text-foreground truncate">{teamMembers[1]?.name || '-'}</h3>
                    <p className="text-2xl font-bold text-gradient-primary mt-2">{teamMembers[1]?.average_score || 0}</p>
                    <p className="text-xs text-muted-foreground">avg score</p>
                  </CardContent>
                </Card>

                {/* First Place */}
                <Card className="border-warning/50 bg-warning/5 shadow-glow-warning">
                  <CardContent className="pt-6 text-center">
                    <div className="w-20 h-20 bg-gradient-gold rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg">
                      <Crown className="w-10 h-10 text-yellow-900" />
                    </div>
                    <Badge variant="gold" className="mb-2">1st Place</Badge>
                    <h3 className="font-bold text-lg text-foreground truncate">{teamMembers[0]?.name || '-'}</h3>
                    <p className="text-3xl font-bold text-gradient-primary mt-2">{teamMembers[0]?.average_score || 0}</p>
                    <p className="text-xs text-muted-foreground">avg score</p>
                    {teamMembers[0]?.streak && teamMembers[0].streak > 0 && (
                      <div className="flex items-center justify-center gap-1 mt-2 text-streak">
                        <Flame className="w-4 h-4" />
                        <span className="text-sm font-semibold">{teamMembers[0].streak} day streak</span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Third Place */}
                <Card className="mt-12 border-level-bronze/50 bg-level-bronze/5">
                  <CardContent className="pt-6 text-center">
                    <div className="w-14 h-14 bg-level-bronze rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg">
                      <Award className="w-7 h-7 text-white" />
                    </div>
                    <Badge variant="bronze" className="mb-2">3rd Place</Badge>
                    <h3 className="font-bold text-foreground truncate">{teamMembers[2]?.name || '-'}</h3>
                    <p className="text-xl font-bold text-gradient-primary mt-2">{teamMembers[2]?.average_score || 0}</p>
                    <p className="text-xs text-muted-foreground">avg score</p>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Full Leaderboard */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-primary" />
                  Full Rankings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {teamMembers.map((member) => (
                  <LeaderboardRow
                    key={member.id}
                    rank={member.rank}
                    previousRank={member.previousRank}
                    name={member.name}
                    score={member.average_score}
                    subtitle={`${member.total_sessions} sessions • Best: ${member.best_score}`}
                    isCurrentUser={member.id === currentUserId}
                  />
                ))}
              </CardContent>
            </Card>

            {/* Motivational Footer */}
            <div className="mt-8 text-center">
              <Card className="inline-block">
                <CardContent className="py-4 px-6">
                  <div className="flex items-center gap-3">
                    <Flame className="w-6 h-6 text-streak animate-streak-flame" />
                    <p className="text-foreground font-medium">
                      Keep training to climb the leaderboard and improve your sales skills!
                    </p>
                    <Flame className="w-6 h-6 text-streak animate-streak-flame" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
