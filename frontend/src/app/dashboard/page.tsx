'use client';

/**
 * Team Dashboard / Leaderboard Page
 *
 * Gamified leaderboard with rankings, stats, and competition
 */

import { useEffect, useMemo, useState } from 'react';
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
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { LeaderboardRow, ScoreDisplay, UserProfileModal } from '@/components/gamification';
import { cn } from '@/lib/utils';
import { useGamificationStore } from '@/store/gamificationStore';
import { useAuthStore } from '@/store/authStore';

interface TeamMember {
  id: string;
  name: string;
  total_sessions: number;
  average_score: number;
  best_score: number;
  xp_total: number;
  rank: number;
  previousRank?: number;
  streak?: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const currentUserId = user?.id || '';

  const { leaderboard, initialized, loading: gamificationLoading, refreshLeaderboard } = useGamificationStore();
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedUserName, setSelectedUserName] = useState<string | null>(null);

  useEffect(() => {
    // Initialize if not already done
    const { initialize } = useGamificationStore.getState();
    if (!initialized) {
      initialize().finally(() => setLoading(false));
    } else {
      // Refresh leaderboard on page mount
      refreshLeaderboard().finally(() => setLoading(false));
    }
  }, [initialized, refreshLeaderboard]);

  const teamMembers: TeamMember[] = useMemo(() => {
    return (leaderboard || []).map((m) => ({
      id: m.user_id,
      name: m.name,
      total_sessions: m.total_sessions,
      average_score: m.average_score,
      best_score: m.best_score,
      xp_total: m.xp_total,
      rank: m.rank,
      previousRank: m.previous_rank ?? undefined,
      streak: m.streak_current,
    }));
  }, [leaderboard]);

  // Calculate team stats
  const teamStats = {
    totalMembers: teamMembers.length,
    totalSessions: teamMembers.reduce((sum, m) => sum + m.total_sessions, 0),
    teamAverage: Math.round(teamMembers.reduce((sum, m) => sum + m.average_score, 0) / (teamMembers.length || 1)),
    highestScore: Math.max(...teamMembers.map(m => m.best_score), 0),
  };

  // Get current user's rank
  const currentUser = teamMembers.find(m => m.id === currentUserId);

  // Show loading only if we're actually loading and haven't gotten any data yet
  if ((loading || gamificationLoading) && !initialized && teamMembers.length === 0) {
    return (
      <ProtectedRoute>
        <RoleProtectedRoute allowedRoles={['manager', 'admin', 'superadmin']} redirectTo="/">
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
        </RoleProtectedRoute>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <RoleProtectedRoute allowedRoles={['manager', 'admin', 'superadmin']} redirectTo="/">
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
                      <span>{currentUser.xp_total.toLocaleString()} XP</span>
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
                    <p className="text-2xl font-bold text-gradient-primary mt-2">{(teamMembers[1]?.xp_total || 0).toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">XP</p>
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
                    <p className="text-3xl font-bold text-gradient-primary mt-2">{(teamMembers[0]?.xp_total || 0).toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">XP</p>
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
                    <p className="text-xl font-bold text-gradient-primary mt-2">{(teamMembers[2]?.xp_total || 0).toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">XP</p>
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
                {teamMembers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Trophy className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No leaderboard data available yet.</p>
                    <p className="text-sm mt-2">Complete training sessions to appear on the leaderboard!</p>
                  </div>
                ) : (
                  teamMembers.map((member) => (
                    <LeaderboardRow
                      key={member.id}
                      rank={member.rank}
                      previousRank={member.previousRank}
                      name={member.name}
                      score={member.xp_total}
                      subtitle={`${member.total_sessions} sessions • Avg: ${member.average_score} • Best: ${member.best_score}`}
                      isCurrentUser={member.id === currentUserId}
                      userId={member.id}
                      onClick={() => {
                        setSelectedUserId(member.id);
                        setSelectedUserName(member.name);
                      }}
                    />
                  ))
                )}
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
          
          {/* User Profile Modal */}
          {selectedUserId && selectedUserName && (
            <UserProfileModal
              userId={selectedUserId}
              userName={selectedUserName}
              isOpen={!!selectedUserId}
              onClose={() => {
                setSelectedUserId(null);
                setSelectedUserName(null);
              }}
            />
          )}
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
