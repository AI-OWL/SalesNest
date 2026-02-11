'use client';

/**
 * Achievements Page - Professional & Modern Design
 * 
 * Consolidated page showing Achievements, Skills Heatmap, and Leaderboard
 * with a polished, professional UI
 */

import { useEffect, useMemo, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Trophy, Sparkles, Flame, TrendingUp, Lock, BarChart3, Users, Zap, Award, Target, Star, Crown, Gem, BookOpen } from 'lucide-react';
import { AchievementCard, ScoreDisplay, LeaderboardRow, StreakBadge, LevelBadge, XPBar, AchievementCategoryModal } from '@/components/gamification';
import { UserProfileModal } from '@/components/gamification/UserProfileModal';
import { AchievementGuide } from '@/components/gamification/AchievementGuide';
import { useGamificationStore } from '@/store/gamificationStore';
import { useAuthStore } from '@/store/authStore';
import { gamificationApi } from '@/features/gamification/api';
import { RepHeatmapGrid } from '@/features/heatmap/components/HeatmapGrid';
import { getRepHeatmap, RepHeatmapResponse } from '@/features/heatmap/api';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { XPLineChart } from '@/components/charts/XPLineChart';

function rarityToBadge(rarity: string) {
  if (rarity === 'legendary') return 'gold';
  if (rarity === 'epic') return 'xp';
  if (rarity === 'rare') return 'silver';
  return 'outline';
}

function getRarityIcon(rarity: string) {
  switch (rarity) {
    case 'legendary':
      return <Crown className="w-5 h-5 text-warning" />;
    case 'epic':
      return <Gem className="w-5 h-5 text-secondary" />;
    case 'rare':
      return <Star className="w-5 h-5 text-accent" />;
    default:
      return <Award className="w-5 h-5 text-muted-foreground" />;
  }
}

export default function AchievementsPage() {
  const { user } = useAuthStore();
  const { 
    achievements, 
    xpSeries, 
    leaderboard,
    summary,
    initialized, 
    loading, 
    refreshAchievements,
    refreshLeaderboard 
  } = useGamificationStore();
  
  const [activeTab, setActiveTab] = useState('achievements');
  const [skillsData, setSkillsData] = useState<RepHeatmapResponse | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedUserName, setSelectedUserName] = useState<string | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'streak' | 'training' | 'performance' | 'login'>('all');
  const [allAchievements, setAllAchievements] = useState<any[]>([]);

  const currentUserId = user?.id || '';

  // Initialize gamification only once - AppShell handles this, but this is a safety check
  useEffect(() => {
    const store = useGamificationStore.getState();
    // Only initialize if not already initialized and not currently loading
    if (!store.initialized && !store.loading) {
      store.initialize().catch(err => {
        console.error('Failed to initialize gamification:', err);
      });
    }
  }, [initialized]); // Only depend on initialized to prevent loops

  // Load skills data when Skills tab is active
  useEffect(() => {
    if (activeTab === 'skills' && !skillsData && !skillsLoading && initialized) {
      setSkillsLoading(true);
      setSkillsError(null);
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(endDate.getDate() - 30);
      
      getRepHeatmap(undefined, {
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
      })
        .then((data) => {
          setSkillsData(data);
        })
        .catch((err) => {
          setSkillsError(err instanceof Error ? err.message : 'Failed to load skills data');
        })
        .finally(() => {
          setSkillsLoading(false);
        });
    }
  }, [activeTab, skillsData, skillsLoading, initialized]);

  // Fetch all achievements for the guide
  useEffect(() => {
    const fetchAllAchievements = async () => {
      try {
        const allAchs = await gamificationApi.achievements();
        // Convert AchievementItem[] to the format expected by AchievementGuide
        const formatted = (allAchs || []).map((ach: any) => ({
          code: ach.code,
          title: ach.title,
          description: ach.description,
          rarity: ach.rarity,
          category: ach.category,
          criteria: ach.criteria,
          xp_reward: ach.xp_reward,
        }));
        setAllAchievements(formatted);
      } catch (error) {
        console.error('Failed to fetch all achievements:', error);
      }
    };
    if (initialized) {
      fetchAllAchievements();
    }
  }, [initialized]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const totalCount = achievements.length;
  const streakBadges = achievements.filter((a) => a.category === 'streak' && a.unlocked).length;
  const trainingBadges = achievements.filter((a) => a.category === 'training' && a.unlocked).length;

  const last14 = useMemo(() => xpSeries.slice(-14), [xpSeries]);
  const maxXp = Math.max(...last14.map((p) => p.xp), 1);

  const showSkeleton = loading && !initialized;

  // Convert leaderboard to team members format
  const teamMembers = useMemo(() => {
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

  const currentUser = teamMembers.find(m => m.id === currentUserId);

  // Group achievements by category - ensure streak category is always shown
  const achievementsByCategory = useMemo(() => {
    const grouped: Record<string, typeof achievements> = {
      streak: [],
      training: [],
      performance: [],
      login: [],
      other: [],
    };
    
    achievements.forEach(ach => {
      const category = (ach.category || 'other').toLowerCase();
      if (grouped[category]) {
        grouped[category].push(ach);
      } else {
        grouped.other.push(ach);
      }
    });
    
    
    return grouped;
  }, [achievements]);

  if (showSkeleton) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="min-h-screen bg-gradient-surface">
            <div className="container mx-auto px-4 py-8 space-y-8">
              <Skeleton className="h-40 w-full rounded-3xl" />
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-12 rounded-lg" />
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <Skeleton key={i} className="h-48 rounded-2xl" />
                ))}
              </div>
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
          <div className="container mx-auto px-4 py-8 space-y-8">
            {/* Hero Header */}
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/20 via-primary/10 to-transparent p-8 border border-primary/20"
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
              <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-gradient-primary rounded-2xl flex items-center justify-center shadow-glow">
                    <Trophy className="w-8 h-8 text-white" />
                  </div>
                  <div>
                    <h1 className="text-4xl font-bold text-foreground mb-2">Achievements & Progress</h1>
                    <p className="text-lg text-muted-foreground">Track your growth, unlock badges, and climb the ranks</p>
                  </div>
                </div>
                {/* Quick Stats */}
                {summary && (
                  <div className="flex items-center gap-4">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-primary">{summary.level || 1}</div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">Level</div>
                    </div>
                    <div className="h-12 w-px bg-border" />
                    <div className="text-center">
                      <div className="text-3xl font-bold text-primary">{summary.xp_total?.toLocaleString() || 0}</div>
                      <div className="text-xs text-muted-foreground uppercase tracking-wider">Total XP</div>
                    </div>
                    <div className="h-12 w-px bg-border" />
                    <StreakBadge days={summary.streak_current || 0} size="lg" />
                  </div>
                )}
              </div>
            </motion.div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-4 bg-surface/50 backdrop-blur-sm border border-white/10">
                <TabsTrigger value="achievements" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                  <Trophy className="w-4 h-4" />
                  Achievements
                </TabsTrigger>
                <TabsTrigger value="skills" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                  <BarChart3 className="w-4 h-4" />
                  Skills
                </TabsTrigger>
                <TabsTrigger value="leaderboard" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                  <Users className="w-4 h-4" />
                  Leaderboard
                </TabsTrigger>
                <TabsTrigger value="guide" className="gap-2 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">
                  <BookOpen className="w-4 h-4" />
                  Guide
                </TabsTrigger>
              </TabsList>

              {/* Achievements Tab */}
              <TabsContent value="achievements" className="space-y-8 mt-8">
                {/* Summary Cards - Bento Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.1 }}
                  >
                    <Card 
                      variant="glass" 
                      className="relative overflow-hidden border-success/20 hover:border-success/40 transition-all cursor-pointer"
                      onClick={() => {
                        setSelectedCategory('all');
                        setCategoryModalOpen(true);
                      }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-br from-success/10 to-transparent opacity-50" />
                      <CardContent className="pt-6 text-center relative">
                        <div className="w-16 h-16 bg-success/20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-glow-success">
                          <Sparkles className="w-8 h-8 text-success" />
                        </div>
                        <div className="text-5xl font-bold text-success mb-2">{unlockedCount}</div>
                        <div className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Unlocked</div>
                        <div className="text-xs text-muted-foreground mt-1">out of {totalCount} total</div>
                        <div className="mt-4 h-2 w-full bg-muted rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${totalCount > 0 ? (unlockedCount / totalCount) * 100 : 0}%` }}
                            transition={{ duration: 1, delay: 0.3 }}
                            className="h-full bg-gradient-to-r from-success to-success/60 rounded-full"
                          />
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.2 }}
                  >
                    <Card 
                      variant="glass" 
                      className="relative overflow-hidden border-warning/20 hover:border-warning/40 transition-all cursor-pointer"
                      onClick={() => {
                        setSelectedCategory('streak');
                        setCategoryModalOpen(true);
                      }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-br from-warning/10 to-transparent opacity-50" />
                      <CardContent className="pt-6 text-center relative">
                        <div className="w-16 h-16 bg-warning/20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-glow-warning">
                          <Flame className="w-8 h-8 text-warning" />
                        </div>
                        <div className="text-5xl font-bold text-warning mb-2">{streakBadges}</div>
                        <div className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Streak Badges</div>
                        <div className="text-xs text-muted-foreground mt-1">Keep your streak alive!</div>
                      </CardContent>
                    </Card>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 }}
                  >
                    <Card 
                      variant="glass" 
                      className="relative overflow-hidden border-primary/20 hover:border-primary/40 transition-all cursor-pointer"
                      onClick={() => {
                        setSelectedCategory('training');
                        setCategoryModalOpen(true);
                      }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-50" />
                      <CardContent className="pt-6 text-center relative">
                        <div className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-glow">
                          <Target className="w-8 h-8 text-primary" />
                        </div>
                        <div className="text-5xl font-bold text-primary mb-2">{trainingBadges}</div>
                        <div className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Training Badges</div>
                        <div className="text-xs text-muted-foreground mt-1">Practice makes perfect</div>
                      </CardContent>
                    </Card>
                  </motion.div>
                </div>

                {/* XP Progress & Chart */}
                {summary && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* XP Progress Card */}
                    <Card variant="glass" className="border-primary/20">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Zap className="w-5 h-5 text-primary" />
                          Current Level Progress
                        </CardTitle>
                        <CardDescription>
                          Level {summary.level || 1} • {summary.xp_in_level || 0} / {summary.xp_to_next || 100} XP
                        </CardDescription>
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

                    {/* XP Timeline Chart - Clean Design */}
                    <Card variant="glass" className="border-white/10 overflow-hidden">
                      <CardHeader className="pb-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <CardTitle className="text-xl font-bold mb-1">XP Timeline</CardTitle>
                            <CardDescription className="text-sm">Last 14 days activity</CardDescription>
                          </div>
                          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                            <TrendingUp className="w-5 h-5 text-primary" />
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-0">
                        {loading ? (
                          <Skeleton className="h-48 w-full rounded-lg" />
                        ) : last14.length > 0 ? (
                          <div className="space-y-4">
                            {/* Proper Graph Chart */}
                            <div className="w-full h-48">
                              <XPLineChart data={last14} height={192} />
                            </div>
                            
                            {/* Stats Footer */}
                            <div className="flex items-center justify-between pt-4 border-t border-border/50">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-primary" />
                                <span className="text-sm font-medium text-foreground">
                                  Total: <span className="text-primary font-bold">{last14.reduce((sum, p) => sum + p.xp, 0).toLocaleString()}</span> XP
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-primary/50" />
                                <span className="text-sm font-medium text-muted-foreground">
                                  Avg: <span className="text-foreground font-semibold">{Math.round(last14.reduce((sum, p) => sum + p.xp, 0) / last14.length)}</span> XP/day
                                </span>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-12 text-muted-foreground">
                            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-muted/50 flex items-center justify-center">
                              <TrendingUp className="w-8 h-8 opacity-50" />
                            </div>
                            <p className="font-medium mb-1">No XP data yet</p>
                            <p className="text-sm">Start training to see your progress!</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Achievements Grid - Grouped by Category */}
                <div className="space-y-8">
                  {Object.entries(achievementsByCategory).map(([category, categoryAchievements]) => {
                    // Always show streak category even if empty (so user knows it exists)
                    if (categoryAchievements.length === 0 && category !== 'streak') return null;
                    
                    const categoryUnlocked = categoryAchievements.filter(a => a.unlocked).length;
                    const categoryLabels: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
                      streak: { label: 'Streak Achievements', icon: <Flame className="w-5 h-5" />, color: 'warning' },
                      training: { label: 'Training Achievements', icon: <Target className="w-5 h-5" />, color: 'primary' },
                      performance: { label: 'Performance Achievements', icon: <TrendingUp className="w-5 h-5" />, color: 'success' },
                      login: { label: 'Login Achievements', icon: <Zap className="w-5 h-5" />, color: 'accent' },
                      other: { label: 'Other Achievements', icon: <Award className="w-5 h-5" />, color: 'secondary' },
                    };
                    
                    const categoryInfo = categoryLabels[category] || categoryLabels.other;
                    
                    return (
                      <motion.div
                        key={category}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                      >
                        <Card variant="glass" className="border-white/10">
                          <CardHeader>
                            <div className="flex items-center justify-between">
                              <CardTitle className="flex items-center gap-3">
                                <div className={`w-10 h-10 bg-${categoryInfo.color}/20 rounded-xl flex items-center justify-center text-${categoryInfo.color}`}>
                                  {categoryInfo.icon}
                                </div>
                                <span>{categoryInfo.label}</span>
                              </CardTitle>
                              <Badge variant="outline" className="gap-2">
                                {categoryUnlocked} / {categoryAchievements.length} unlocked
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent>
                            {categoryAchievements.length === 0 ? (
                              <div className="text-center py-8 text-muted-foreground">
                                <div className="w-12 h-12 mx-auto mb-4 opacity-50 flex items-center justify-center">
                                  {categoryInfo.icon}
                                </div>
                                <p className="text-sm font-medium">No {categoryInfo.label.toLowerCase()} yet</p>
                                {category === 'streak' && (
                                  <p className="text-xs mt-2">Keep your streak going to unlock achievements!</p>
                                )}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {categoryAchievements.map((a, idx) => (
                                  <motion.div
                                    key={a.code}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: 0.5 + idx * 0.05 }}
                                  >
                                    <AchievementCard
                                      title={a.title}
                                      description={a.description}
                                      rarity={a.rarity as any}
                                      unlocked={a.unlocked}
                                      progress={a.progress ?? 0}
                                      maxProgress={a.max_progress ?? 0}
                                      icon={a.unlocked ? (
                                        <Trophy className="h-6 w-6" />
                                      ) : (
                                        <Lock className="h-6 w-6" />
                                      )}
                                      className={a.unlocked ? 'hover:scale-105 transition-transform' : 'opacity-75'}
                                    />
                                  </motion.div>
                                ))}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              </TabsContent>

              {/* Skills Tab */}
              <TabsContent value="skills" className="space-y-6 mt-8">
                <Card variant="glass" className="border-primary/20">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-primary" />
                      Skill Heatmap
                    </CardTitle>
                    <CardDescription>
                      Visualize your strengths and weaknesses across all skills
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {skillsLoading ? (
                      <div className="space-y-4">
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                        <Skeleton className="h-8 w-full" />
                      </div>
                    ) : skillsError ? (
                      <Alert variant="destructive">
                        <AlertCircle className="w-4 h-4" />
                        <AlertDescription>{skillsError}</AlertDescription>
                      </Alert>
                    ) : skillsData ? (
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-xl font-semibold">{skillsData.rep_name}</h3>
                          <p className="text-sm text-muted-foreground">
                            {new Date(skillsData.period_start).toLocaleDateString()} -{' '}
                            {new Date(skillsData.period_end).toLocaleDateString()}
                          </p>
                        </div>
                        {skillsData.cells.length === 0 ? (
                          <div className="text-center py-12 text-muted-foreground">
                            <BarChart3 className="w-16 h-16 mx-auto mb-4 opacity-50" />
                            <p className="text-lg font-medium">No skill data available</p>
                            <p className="text-sm mt-2">Complete training sessions to see your skill heatmap.</p>
                          </div>
                        ) : (
                          <RepHeatmapGrid
                            cells={skillsData.cells}
                            onCellClick={(skillId) => {
                              console.log('Cell clicked:', skillId);
                            }}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-muted-foreground">
                        <BarChart3 className="w-16 h-16 mx-auto mb-4 opacity-50" />
                        <p>Loading skills data...</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Leaderboard Tab */}
              <TabsContent value="leaderboard" className="space-y-6 mt-8">
                {/* Your Position Card */}
                {currentUser && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Card variant="glass" className="border-primary/30 bg-gradient-to-br from-primary/10 to-primary/5 relative overflow-hidden">
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-primary/20 via-transparent to-transparent" />
                      <CardContent className="py-6 relative">
                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                          <div className="flex items-center gap-4">
                            <div className="w-16 h-16 bg-gradient-primary rounded-2xl flex items-center justify-center shadow-glow">
                              <Trophy className="w-8 h-8 text-white" />
                            </div>
                            <div>
                              <div className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-1">Your Position</div>
                              <div className="text-3xl font-bold text-foreground">
                                Rank #{currentUser.rank}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-6">
                            <div className="text-center">
                              <div className="text-2xl font-bold text-primary">{currentUser.xp_total.toLocaleString()}</div>
                              <div className="text-xs text-muted-foreground">Total XP</div>
                            </div>
                            <div className="h-12 w-px bg-border" />
                            <div className="text-center">
                              <div className="text-2xl font-bold text-primary">{currentUser.total_sessions}</div>
                              <div className="text-xs text-muted-foreground">Sessions</div>
                            </div>
                            <div className="h-12 w-px bg-border" />
                            <div className="text-center">
                              <div className="text-2xl font-bold text-primary">{currentUser.average_score}</div>
                              <div className="text-xs text-muted-foreground">Avg Score</div>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                )}

                {/* Full Leaderboard */}
                <Card variant="glass" className="border-white/10">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="w-5 h-5 text-primary" />
                      Full Rankings
                    </CardTitle>
                    <CardDescription>
                      See how you stack up against your team
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {teamMembers.length === 0 ? (
                      <div className="text-center py-16 text-muted-foreground">
                        <Trophy className="w-16 h-16 mx-auto mb-4 opacity-50" />
                        <p className="text-lg font-medium">No leaderboard data available yet</p>
                        <p className="text-sm mt-2">Complete training sessions to appear on the leaderboard!</p>
                      </div>
                    ) : (
                      teamMembers.map((member, idx) => (
                        <motion.div
                          key={member.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.03 }}
                        >
                          <LeaderboardRow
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
                        </motion.div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Guide Tab */}
              <TabsContent value="guide" className="space-y-6 mt-8">
                <AchievementGuide achievements={allAchievements as any} />
              </TabsContent>
            </Tabs>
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

        {/* Category Modal */}
        <AchievementCategoryModal
          open={categoryModalOpen}
          onClose={() => setCategoryModalOpen(false)}
          category={selectedCategory}
          achievements={achievements}
          onAchievementUnlocked={async (achievement) => {
            // Refresh achievements and summary to show updated data
            await refreshAchievements();
            // The celebration animation will be shown by the modal
          }}
        />
      </AppShell>
    </ProtectedRoute>
  );
}
