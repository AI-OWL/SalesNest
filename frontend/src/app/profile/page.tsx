'use client';

/**
 * User Profile Page
 * 
 * Shows complete user information, achievements, XP, leaderboard position, and activity heatmap
 */
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { XPBar } from '@/components/gamification/XPBar';
import { StreakBadge } from '@/components/gamification/StreakBadge';
import { LevelBadge } from '@/components/gamification/LevelBadge';
import { ActivityHeatmap } from '@/components/profile/ActivityHeatmap';
import {
  getMyGamification,
  getAchievements,
  getLeaderboard,
  getUserActivity,
  GamificationSummary,
  AchievementItem,
  UserActivityResponse,
  LeaderboardEntry,
} from '@/features/gamification/api';
import {
  Trophy,
  Award,
  TrendingUp,
  Target,
  Clock,
  Flame,
  Edit,
  BarChart3,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function ProfilePage() {
  const { user } = useAuthStore();
  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [activity, setActivity] = useState<UserActivityResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadData = async () => {
      if (!user) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const [summaryData, achievementsData, activityData, leaderboardData] = await Promise.all([
          getMyGamification().catch(err => {
            console.error('Failed to load gamification summary:', err);
            return null;
          }),
          getAchievements().catch(err => {
            console.error('Failed to load achievements:', err);
            return [];
          }),
          getUserActivity(365).catch(err => {
            console.error('Failed to load activity:', err);
            return null;
          }),
          getLeaderboard(100).catch(err => {
            console.error('Failed to load leaderboard:', err);
            return [];
          }),
        ]);

        setSummary(summaryData);
        setAchievements(achievementsData || []);
        setActivity(activityData);
        setLeaderboard(leaderboardData || []);
      } catch (err) {
        console.error('Error loading profile data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load profile data');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [user]);

  const userInitials = user?.email
    ?.split('@')[0]
    .slice(0, 2)
    .toUpperCase() || 'SN';

  const avatarSrc = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || '';
  const gender = (user?.user_metadata?.gender as string)?.toLowerCase();
  const defaultAvatarUrl =
    !avatarSrc && user?.id
      ? `https://api.dicebear.com/7.x/avataaars-neutral/svg?seed=${encodeURIComponent(String(user.id) + (gender === 'female' ? '-f' : '-m'))}`
      : '';

  // Calculate rank from leaderboard - use entry rank if available, otherwise calculate from position
  const userRankEntry = leaderboard.find(entry => entry.user_id === user?.id);
  const userRank = userRankEntry?.rank || (leaderboard.length > 0 && userRankEntry 
    ? leaderboard.findIndex(entry => entry.user_id === user?.id) + 1 
    : null) || summary?.rank || null;
  
  // Show page even if some data is missing
  if (!user) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="container mx-auto p-6">
            <Alert variant="destructive">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription>Please log in to view your profile.</AlertDescription>
            </Alert>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="container mx-auto p-6 space-y-6">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (error && !summary && achievements.length === 0) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="container mx-auto p-6">
            <Alert variant="destructive">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="container mx-auto p-6 space-y-6 max-w-6xl">
          {/* Profile Header */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-6">
                  <Avatar className="h-24 w-24 border-4 border-primary">
                    <AvatarImage src={avatarSrc || defaultAvatarUrl} alt="" />
                    <AvatarFallback className="bg-gradient-primary text-white text-2xl font-bold">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h1 className="text-3xl font-bold mb-2">
                      {user?.email?.split('@')[0] || 'User'}
                    </h1>
                    <p className="text-muted-foreground mb-4">{user?.email}</p>
                    <div className="flex items-center gap-4 flex-wrap">
                      {/* Always show level and streak, even if summary is loading */}
                      <LevelBadge level={summary?.level || 1} size="lg" showLabel />
                      <StreakBadge days={summary?.streak_current || 0} size="lg" showLabel />
                      {userRank && userRank > 0 && (
                        <Badge variant="outline" className="gap-2">
                          <Trophy className="w-4 h-4 text-warning" />
                          Rank #{userRank}
                        </Badge>
                      )}
                      {summary && (
                        <Badge variant="secondary" className="gap-2">
                          <TrendingUp className="w-4 h-4" />
                          {summary.xp_total.toLocaleString()} XP
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
                <Button variant="outline" size="sm" className="gap-2">
                  <Edit className="w-4 h-4" />
                  Edit Profile
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-primary mb-1">
                    {summary?.xp_total || 0}
                  </div>
                  <div className="text-sm text-muted-foreground">Total XP</div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-success mb-1">
                    {summary?.total_sessions || 0}
                  </div>
                  <div className="text-sm text-muted-foreground">Sessions</div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-warning mb-1">
                    {summary?.average_score || 0}
                  </div>
                  <div className="text-sm text-muted-foreground">Avg Score</div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-accent mb-1">
                    {summary?.best_score || 0}
                  </div>
                  <div className="text-sm text-muted-foreground">Best Score</div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* XP Progress */}
          {summary && (
            <Card>
              <CardHeader>
                <CardTitle>XP Progress</CardTitle>
                <CardDescription>Level {summary.level || 1} - {summary.xp_in_level || 0} / {summary.xp_to_next || 100} XP</CardDescription>
              </CardHeader>
              <CardContent>
                <XPBar
                  currentXP={summary.xp_in_level || 0}
                  maxXP={summary.xp_to_next || 100}
                  level={summary.level || 1}
                  size="lg"
                />
              </CardContent>
            </Card>
          )}

          {/* Activity Heatmap */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Activity Heatmap
              </CardTitle>
              <CardDescription>
                {activity ? (
                  <>
                    {activity.total_active_days} active days in the past year • Max streak: {activity.max_streak} days
                  </>
                ) : (
                  'Your daily activity and training sessions'
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activity ? (
                <ActivityHeatmap
                  activities={activity.activities}
                  startDate={activity.start_date}
                  endDate={activity.end_date}
                />
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  {isLoading ? 'Loading activity data...' : 'No activity data available yet. Start training to see your activity heatmap!'}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Achievements */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Award className="w-5 h-5" />
                  All Achievements
                </span>
                <Badge variant="outline">
                  {achievements.filter(a => a.unlocked).length} / {achievements.length} unlocked
                </Badge>
              </CardTitle>
              <CardDescription>
                Unlock achievements by logging in, maintaining streaks, and completing training sessions
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Group achievements by category */}
              {['streak', 'training', 'performance', 'general'].map((category) => {
                const categoryAchievements = achievements.filter(a => a.category === category);
                if (categoryAchievements.length === 0) return null;
                
                const categoryLabels: Record<string, string> = {
                  streak: 'Streak Badges',
                  training: 'Training Badges',
                  performance: 'Performance Badges',
                  general: 'General Achievements',
                };
                
                return (
                  <div key={category} className="mb-6 last:mb-0">
                    <h3 className="text-lg font-semibold mb-3 text-foreground">
                      {categoryLabels[category] || category}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {categoryAchievements.map((achievement) => (
                  <div
                    key={achievement.code}
                    className={cn(
                      'p-4 rounded-lg border transition-all',
                      achievement.unlocked
                        ? 'border-primary/50 bg-primary/5 shadow-sm'
                        : 'border-border bg-muted/30 opacity-60'
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {achievement.unlocked ? (
                          <Award className="w-5 h-5 text-primary" />
                        ) : (
                          <Award className="w-5 h-5 text-muted-foreground" />
                        )}
                        <h3 className="font-semibold">{achievement.title}</h3>
                      </div>
                      {achievement.unlocked && (
                        <Badge variant="secondary" className="text-xs">
                          Unlocked
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">
                      {achievement.description}
                    </p>
                    {achievement.max_progress > 0 && (
                      <div className="mt-2">
                        <div className="flex justify-between text-xs text-muted-foreground mb-1">
                          <span>Progress</span>
                          <span>
                            {achievement.progress} / {achievement.max_progress}
                          </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{
                              width: `${(achievement.progress / achievement.max_progress) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                    {achievement.xp_reward > 0 && (
                      <div className="mt-2 text-xs text-muted-foreground">
                        +{achievement.xp_reward} XP reward
                      </div>
                    )}
                  </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}

