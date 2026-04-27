'use client';

/**
 * User Profile Modal
 * 
 * Displays comprehensive profile information for a user from the leaderboard
 */
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Trophy, Zap, Flame, Target, TrendingUp, Award, Crown, Gem, Star, Lock, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { AchievementCard, StreakBadge, LevelBadge, XPBar } from '@/components/gamification';
import { gamificationApi, type GamificationSummary, type AchievementItem } from '@/features/gamification/api';
import { cn } from '@/lib/utils';

interface UserProfileModalProps {
  userId: string;
  userName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function UserProfileModal({ userId, userName, isOpen, onClose }: UserProfileModalProps) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<GamificationSummary | null>(null);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !userId) return;

    const fetchProfile = async () => {
      setLoading(true);
      setError(null);
      try {
        const [profileData, achievementsData] = await Promise.all([
          gamificationApi.getUserProfile(userId),
          gamificationApi.getUserAchievements(userId),
        ]);
        setProfile(profileData);
        setAchievements(achievementsData || []);
      } catch (err: any) {
        console.error('Failed to fetch user profile:', err);
        setError(err.message || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [isOpen, userId]);

  const initials = userName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const totalCount = achievements.length;

  // Group achievements by category
  const achievementsByCategory: Record<string, AchievementItem[]> = {
    streak: [],
    training: [],
    performance: [],
    login: [],
    other: [],
  };

  achievements.forEach((ach) => {
    const category = ach.category || 'other';
    if (achievementsByCategory[category]) {
      achievementsByCategory[category].push(ach);
    } else {
      achievementsByCategory.other.push(ach);
    }
  });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden border-border bg-gradient-surface p-0">
        <div className="overflow-y-auto max-h-[90vh] scrollbar-hide px-6 py-4">
          <DialogHeader className="sticky top-0 bg-gradient-surface z-10 pb-4 border-b border-border/50 mb-4">
            <DialogTitle className="text-2xl font-bold flex items-center gap-3">
              <Avatar className="h-12 w-12 border-2 border-primary">
                <AvatarImage src={undefined} alt={userName} />
                <AvatarFallback className="bg-cyan-700 text-white font-bold text-lg">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span>{userName}&apos;s Profile</span>
            </DialogTitle>
          </DialogHeader>

          {loading ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-6">
            {/* Animated Loading Spinner */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="relative"
            >
              {/* Outer rotating ring */}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                className="w-20 h-20 rounded-full border-4 border-emerald-500/25 border-t-emerald-500"
              />
              {/* Inner pulsing circle */}
              <motion.div
                animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                className="absolute inset-0 flex items-center justify-center"
              >
                <div className="w-12 h-12 rounded-full bg-primary/30" />
              </motion.div>
              {/* Center icon */}
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
              </div>
            </motion.div>

            {/* Loading text with pulse */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-center space-y-2"
            >
              <motion.p
                animate={{ opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="text-lg font-semibold text-foreground"
              >
                Loading profile...
              </motion.p>
              <p className="text-sm text-muted-foreground">
                Fetching {userName}&apos;s achievements and stats
              </p>
            </motion.div>

            {/* Animated skeleton cards preview */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="w-full space-y-4 mt-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 + i * 0.1 }}
                  >
                    <Skeleton className="h-24 w-full rounded-lg" />
                  </motion.div>
                ))}
              </div>
              <Skeleton className="h-32 w-full rounded-lg" />
              <div className="grid grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-lg" />
                ))}
              </div>
            </motion.div>
          </div>
        ) : error ? (
          <div className="text-center py-12 text-destructive">
            <p className="text-lg font-medium">{error}</p>
            <p className="text-sm mt-2">Please try again later</p>
          </div>
        ) : profile ? (
          <div className="space-y-6 py-4">
            {/* Hero Stats Section */}
            <Card variant="glass" className="border-primary/20 bg-gradient-to-br from-primary/10 to-transparent">
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="text-center">
                    <div className="text-4xl font-bold text-primary mb-2">{profile.level || 1}</div>
                    <div className="text-sm text-muted-foreground uppercase tracking-wider">Level</div>
                    <LevelBadge level={profile.level || 1} size="sm" className="mt-2" />
                  </div>
                  <div className="text-center">
                    <div className="text-4xl font-bold text-primary mb-2">
                      {profile.xp_total?.toLocaleString() || 0}
                    </div>
                    <div className="text-sm text-muted-foreground uppercase tracking-wider">Total XP</div>
                  </div>
                  <div className="text-center">
                    <StreakBadge days={profile.streak_current || 0} size="lg" />
                    <div className="text-xs text-muted-foreground mt-2">
                      Longest: {profile.streak_longest || 0} days
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="text-4xl font-bold text-primary mb-2">#{profile.rank || '—'}</div>
                    <div className="text-sm text-muted-foreground uppercase tracking-wider">Rank</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* XP Progress */}
            {profile && (
              <Card variant="glass" className="border-primary/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Zap className="w-5 h-5 text-primary" />
                    Level Progress
                  </CardTitle>
                  <CardDescription>
                    Level {profile.level || 1} • {profile.xp_in_level || 0} / {profile.xp_to_next || 100} XP
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <XPBar
                    currentXP={profile.xp_in_level || 0}
                    maxXP={profile.xp_to_next || 100}
                    level={profile.level || 1}
                    size="lg"
                  />
                </CardContent>
              </Card>
            )}

            {/* Training Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card variant="glass" className="border-primary/20">
                <CardContent className="pt-6 text-center">
                  <div className="text-3xl font-bold text-primary mb-2">{profile.total_sessions || 0}</div>
                  <div className="text-sm text-muted-foreground uppercase tracking-wider">Training Sessions</div>
                </CardContent>
              </Card>
              <Card variant="glass" className="border-success/20">
                <CardContent className="pt-6 text-center">
                  <div className="text-3xl font-bold text-success mb-2">{profile.average_score || 0}</div>
                  <div className="text-sm text-muted-foreground uppercase tracking-wider">Average Score</div>
                </CardContent>
              </Card>
              <Card variant="glass" className="border-mastery/20">
                <CardContent className="pt-6 text-center">
                  <div className="text-3xl font-bold text-mastery mb-2">{profile.best_score || 0}</div>
                  <div className="text-sm text-muted-foreground uppercase tracking-wider">Best Score</div>
                </CardContent>
              </Card>
            </div>

            {/* Achievements Summary */}
            <Card variant="glass" className="border-white/10">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-primary" />
                    Achievements
                  </span>
                  <Badge variant="outline" className="gap-2">
                    {unlockedCount} / {totalCount} unlocked
                  </Badge>
                </CardTitle>
                <CardDescription>
                  {unlockedCount > 0
                    ? `${userName} has unlocked ${unlockedCount} achievement${unlockedCount !== 1 ? 's' : ''}`
                    : `${userName} hasn't unlocked any achievements yet`}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {totalCount === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Trophy className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No achievements available</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {Object.entries(achievementsByCategory).map(([category, categoryAchievements]) => {
                      if (categoryAchievements.length === 0) return null;

                      const categoryLabels: Record<string, { label: string; icon: React.ReactNode }> = {
                        streak: { label: 'Streak Achievements', icon: <Flame className="w-4 h-4" /> },
                        training: { label: 'Training Achievements', icon: <Target className="w-4 h-4" /> },
                        performance: { label: 'Performance Achievements', icon: <TrendingUp className="w-4 h-4" /> },
                        login: { label: 'Login Achievements', icon: <Zap className="w-4 h-4" /> },
                        other: { label: 'Other Achievements', icon: <Award className="w-4 h-4" /> },
                      };

                      const categoryInfo = categoryLabels[category] || categoryLabels.other;
                      const categoryUnlocked = categoryAchievements.filter((a) => a.unlocked).length;

                      return (
                        <div key={category}>
                          <div className="flex items-center justify-between mb-3">
                            <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                              {categoryInfo.icon}
                              {categoryInfo.label}
                            </h4>
                            <span className="text-xs text-muted-foreground">
                              {categoryUnlocked} / {categoryAchievements.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {categoryAchievements.map((a) => (
                              <AchievementCard
                                key={a.code}
                                title={a.title}
                                description={a.description}
                                rarity={a.rarity as any}
                                unlocked={a.unlocked}
                                progress={a.progress ?? 0}
                                maxProgress={a.max_progress ?? 0}
                                icon={a.unlocked ? <Trophy className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
                                className={a.unlocked ? '' : 'opacity-75'}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

