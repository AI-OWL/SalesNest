'use client';

/**
 * Achievement Guide Component
 * 
 * Comprehensive guide explaining how to earn XP, badges, and improve ranking
 */
import { motion } from 'framer-motion';
import { 
  Trophy, Zap, Flame, Target, TrendingUp, Award, 
  BookOpen, BarChart3, Star, Crown, Gem, Lock,
  ArrowRight, CheckCircle2, Info, Sparkles
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

interface Achievement {
  code: string;
  title: string;
  description: string;
  rarity: string;
  category: string;
  criteria: Record<string, any>;
  xp_reward: number;
  icon?: string | null;
}

interface AchievementGuideProps {
  achievements: Achievement[];
}

function getRarityInfo(rarity: string) {
  switch (rarity) {
    case 'legendary':
      return { icon: Crown, color: 'warning', label: 'Legendary', description: 'Ultra rare achievements' };
    case 'epic':
      return { icon: Gem, color: 'secondary', label: 'Epic', description: 'Very rare achievements' };
    case 'rare':
      return { icon: Star, color: 'accent', label: 'Rare', description: 'Uncommon achievements' };
    default:
      return { icon: Award, color: 'muted', label: 'Common', description: 'Standard achievements' };
  }
}

function formatCriteria(criteria: Record<string, any>): { title: string; steps: string[] } {
  if (!criteria || Object.keys(criteria).length === 0) {
    return { title: 'Complete the required action', steps: ['Follow the achievement requirements'] };
  }

  const type = criteria.type;
  const threshold = criteria.threshold;

  switch (type) {
    case 'login_count':
      return {
        title: `Log in ${threshold} time${threshold !== 1 ? 's' : ''}`,
        steps: [
          'Log in to the application daily',
          `Reach a total of ${threshold} login${threshold !== 1 ? 's' : ''}`,
          'Each login counts toward your total',
        ],
      };
    case 'streak_days':
      return {
        title: `Maintain a ${threshold}-day streak`,
        steps: [
          'Log in to the application every day',
          'Don\'t miss a day - breaks reset your streak',
          `Keep logging in for ${threshold} consecutive days`,
        ],
      };
    case 'training_sessions':
      return {
        title: `Complete ${threshold} training session${threshold !== 1 ? 's' : ''}`,
        steps: [
          'Go to the Training page',
          'Select a persona and start a training session',
          'Complete the session to earn credit',
          `Complete ${threshold} total session${threshold !== 1 ? 's' : ''}`,
        ],
      };
    case 'best_score_at_least':
      return {
        title: `Achieve a score of ${threshold} or higher`,
        steps: [
          'Complete a training session',
          'Focus on improving your performance',
          `Score ${threshold} or higher in any session`,
          'Your best score across all sessions counts',
        ],
      };
    default:
      return {
        title: 'Meet the achievement criteria',
        steps: ['Follow the requirements shown'],
      };
  }
}

export function AchievementGuide({ achievements }: AchievementGuideProps) {
  // Group achievements by category
  const achievementsByCategory: Record<string, Achievement[]> = {
    streak: [],
    training: [],
    performance: [],
    login: [],
    other: [],
  };

  achievements.forEach((ach) => {
    const category = (ach.category || 'other').toLowerCase();
    if (achievementsByCategory[category]) {
      achievementsByCategory[category].push(ach);
    } else {
      achievementsByCategory.other.push(ach);
    }
  });

  const categoryInfo = {
    streak: { label: 'Streak Achievements', icon: Flame, color: 'warning', description: 'Earned by maintaining daily login streaks' },
    training: { label: 'Training Achievements', icon: Target, color: 'primary', description: 'Earned by completing training sessions' },
    performance: { label: 'Performance Achievements', icon: TrendingUp, color: 'success', description: 'Earned by achieving high scores' },
    login: { label: 'Login Achievements', icon: Zap, color: 'accent', description: 'Earned by logging in regularly' },
  };

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-4"
      >
        <div className="flex items-center justify-center gap-3">
          <div className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center">
            <BookOpen className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-3xl font-bold">How to Earn XP & Badges</h2>
        </div>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          Learn how to level up, unlock achievements, and climb the leaderboard
        </p>
      </motion.div>

      <Tabs defaultValue="xp" className="w-full">
        <TabsList className="grid w-full grid-cols-4 bg-surface/50 backdrop-blur-sm border border-white/10">
          <TabsTrigger value="xp" className="gap-2">
            <Zap className="w-4 h-4" />
            Earn XP
          </TabsTrigger>
          <TabsTrigger value="badges" className="gap-2">
            <Trophy className="w-4 h-4" />
            Badges
          </TabsTrigger>
          <TabsTrigger value="ranking" className="gap-2">
            <BarChart3 className="w-4 h-4" />
            Ranking
          </TabsTrigger>
          <TabsTrigger value="tips" className="gap-2">
            <Sparkles className="w-4 h-4" />
            Tips
          </TabsTrigger>
        </TabsList>

        {/* Earn XP Tab */}
        <TabsContent value="xp" className="space-y-6 mt-6">
          <Card variant="glass" className="border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-primary" />
                How to Earn XP Points
              </CardTitle>
              <CardDescription>
                XP (Experience Points) help you level up and climb the leaderboard
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Daily Login */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-start gap-4 p-4 rounded-lg bg-primary/5 border border-primary/20"
              >
                <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Zap className="w-6 h-6 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-lg mb-2">Daily Login Bonus</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Log in to the application every day to earn XP and maintain your streak.
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>+10 XP</strong> for each daily login</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span>Maintains your <strong>streak</strong> (consecutive days)</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span>Can only be earned <strong>once per day</strong></span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Training Sessions */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 }}
                className="flex items-start gap-4 p-4 rounded-lg bg-primary/5 border border-primary/20"
              >
                <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Target className="w-6 h-6 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-lg mb-2">Training Sessions</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Complete voice training sessions to earn XP based on your performance.
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Base XP:</strong> 25 XP per completed session</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Performance Bonus:</strong> Up to +50 XP for high scores (80+)</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Best Score Bonus:</strong> Extra XP for personal bests</span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Achievements */}
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 }}
                className="flex items-start gap-4 p-4 rounded-lg bg-primary/5 border border-primary/20"
              >
                <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Trophy className="w-6 h-6 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-lg mb-2">Unlocking Achievements</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Each achievement you unlock rewards you with bonus XP.
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Common:</strong> 10-25 XP per achievement</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Rare:</strong> 50-100 XP per achievement</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Epic/Legendary:</strong> 100-500 XP per achievement</span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Level System */}
              <Card variant="glass" className="border-success/20 bg-gradient-to-br from-success/10 to-transparent">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-success" />
                    Level System
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">
                    As you earn XP, you&apos;ll level up. Each level requires more XP than the previous one.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="text-center p-4 bg-surface/50 rounded-lg">
                      <div className="text-2xl font-bold text-success mb-1">Level 1-5</div>
                      <div className="text-xs text-muted-foreground">Quick progression</div>
                      <div className="text-sm mt-2">~100-200 XP per level</div>
                    </div>
                    <div className="text-center p-4 bg-surface/50 rounded-lg">
                      <div className="text-2xl font-bold text-warning mb-1">Level 6-15</div>
                      <div className="text-xs text-muted-foreground">Steady growth</div>
                      <div className="text-sm mt-2">~200-400 XP per level</div>
                    </div>
                    <div className="text-center p-4 bg-surface/50 rounded-lg">
                      <div className="text-2xl font-bold text-primary mb-1">Level 16+</div>
                      <div className="text-xs text-muted-foreground">Elite tier</div>
                      <div className="text-sm mt-2">400+ XP per level</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Badges Tab */}
        <TabsContent value="badges" className="space-y-6 mt-6">
          <Card variant="glass" className="border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-primary" />
                All Available Badges
              </CardTitle>
              <CardDescription>
                Complete challenges to unlock achievements and earn bonus XP
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-8">
              {Object.entries(categoryInfo).map(([category, info]) => {
                const categoryAchievements = achievementsByCategory[category] || [];
                if (categoryAchievements.length === 0) return null;

                const Icon = info.icon;
                return (
                  <motion.div
                    key={category}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <div className="flex items-center gap-3 pb-3 border-b border-border/50">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center",
                        info.color === 'warning' && "bg-warning/20",
                        info.color === 'primary' && "bg-primary/20",
                        info.color === 'success' && "bg-success/20",
                        info.color === 'accent' && "bg-accent/20",
                      )}>
                        <Icon className={cn(
                          "w-5 h-5",
                          info.color === 'warning' && "text-warning",
                          info.color === 'primary' && "text-primary",
                          info.color === 'success' && "text-success",
                          info.color === 'accent' && "text-accent",
                        )} />
                      </div>
                      <div>
                        <h3 className="font-semibold text-lg">{info.label}</h3>
                        <p className="text-sm text-muted-foreground">{info.description}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {categoryAchievements.map((ach, idx) => {
                        const rarityInfo = getRarityInfo(ach.rarity);
                        const RarityIcon = rarityInfo.icon;
                        const criteriaInfo = formatCriteria(ach.criteria);

                        return (
                          <motion.div
                            key={ach.code}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: idx * 0.05 }}
                            className="p-4 rounded-lg border border-border bg-surface/50 hover:border-primary/30 transition-all"
                          >
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <RarityIcon className={cn(
                                  "w-5 h-5",
                                  rarityInfo.color === 'warning' && "text-warning",
                                  rarityInfo.color === 'secondary' && "text-secondary",
                                  rarityInfo.color === 'accent' && "text-accent",
                                  rarityInfo.color === 'muted' && "text-muted-foreground",
                                )} />
                                <h4 className="font-semibold">{ach.title}</h4>
                              </div>
                              {ach.xp_reward > 0 && (
                                <Badge variant="outline" className="text-xs">
                                  +{ach.xp_reward} XP
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mb-3">{ach.description}</p>
                            <div className="space-y-2">
                              <div className="text-xs font-medium text-foreground">How to unlock:</div>
                              <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                                {criteriaInfo.title}
                              </div>
                              <ul className="space-y-1 mt-2">
                                {criteriaInfo.steps.map((step, i) => (
                                  <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                                    <ArrowRight className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <Badge variant="outline" className="mt-2 text-xs">
                              {rarityInfo.label}
                            </Badge>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Ranking Tab */}
        <TabsContent value="ranking" className="space-y-6 mt-6">
          <Card variant="glass" className="border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-primary" />
                How Rankings Work
              </CardTitle>
              <CardDescription>
                Understand how the leaderboard is calculated and how to improve your position
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="p-4 rounded-lg bg-primary/5 border border-primary/20"
                >
                  <h3 className="font-semibold text-lg mb-2 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-primary" />
                    Ranking Criteria
                  </h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Your rank is determined by your total XP. Higher XP = Higher rank!
                  </p>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Primary Factor:</strong> Total XP accumulated</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Tiebreaker:</strong> Number of training sessions completed</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-success" />
                      <span><strong>Updated:</strong> Rankings update in real-time as you earn XP</span>
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 }}
                  className="p-4 rounded-lg bg-success/5 border border-success/20"
                >
                  <h3 className="font-semibold text-lg mb-2 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-success" />
                    How to Improve Your Rank
                  </h3>
                  <div className="space-y-3 mt-3">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-sm font-bold text-success">1</span>
                      </div>
                      <div>
                        <h4 className="font-medium mb-1">Log in Daily</h4>
                        <p className="text-sm text-muted-foreground">
                          Earn 10 XP every day just by logging in. Maintain your streak for bonus achievements!
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-sm font-bold text-success">2</span>
                      </div>
                      <div>
                        <h4 className="font-medium mb-1">Complete Training Sessions</h4>
                        <p className="text-sm text-muted-foreground">
                          Each training session gives you 25+ XP. Focus on improving your scores for bonus XP!
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-sm font-bold text-success">3</span>
                      </div>
                      <div>
                        <h4 className="font-medium mb-1">Unlock Achievements</h4>
                        <p className="text-sm text-muted-foreground">
                          Achievements reward bonus XP (10-500 XP depending on rarity). Check the Badges tab to see all available achievements!
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-full bg-success/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="text-sm font-bold text-success">4</span>
                      </div>
                      <div>
                        <h4 className="font-medium mb-1">Maintain Your Streak</h4>
                        <p className="text-sm text-muted-foreground">
                          Streak achievements unlock at 3, 7, 14, 30+ days. Don&apos;t break your streak!
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>

                <Card variant="glass" className="border-warning/20 bg-gradient-to-br from-warning/10 to-transparent">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Info className="w-5 h-5 text-warning" />
                      Pro Tips
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      <li className="flex items-start gap-2 text-sm">
                        <Star className="w-4 h-4 text-warning mt-0.5 flex-shrink-0" />
                        <span><strong>Consistency is key:</strong> Daily logins add up quickly over time</span>
                      </li>
                      <li className="flex items-start gap-2 text-sm">
                        <Star className="w-4 h-4 text-warning mt-0.5 flex-shrink-0" />
                        <span><strong>Quality over quantity:</strong> High-scoring sessions earn more XP</span>
                      </li>
                      <li className="flex items-start gap-2 text-sm">
                        <Star className="w-4 h-4 text-warning mt-0.5 flex-shrink-0" />
                        <span><strong>Focus on achievements:</strong> They provide significant XP bonuses</span>
                      </li>
                      <li className="flex items-start gap-2 text-sm">
                        <Star className="w-4 h-4 text-warning mt-0.5 flex-shrink-0" />
                        <span><strong>Track your progress:</strong> Check your achievements to see what&apos;s next</span>
                      </li>
                    </ul>
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tips Tab */}
        <TabsContent value="tips" className="space-y-6 mt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card variant="glass" className="border-primary/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-warning" />
                  Streak Strategy
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Set a daily reminder to log in</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Even a quick login counts - you don&apos;t need to do anything else</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Missing one day resets your streak to 0</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Longer streaks unlock rare achievements</span>
                </div>
              </CardContent>
            </Card>

            <Card variant="glass" className="border-success/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5 text-success" />
                  Training Tips
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Complete sessions fully to earn XP</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Focus on improving your scores for bonus XP</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Each session counts toward training achievements</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>High scores unlock performance achievements</span>
                </div>
              </CardContent>
            </Card>

            <Card variant="glass" className="border-accent/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-accent" />
                  Achievement Strategy
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Check the Badges tab to see all available achievements</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Click on locked achievements to see unlock requirements</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Focus on easy achievements first for quick XP</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Rare achievements give the most XP rewards</span>
                </div>
              </CardContent>
            </Card>

            <Card variant="glass" className="border-secondary/20">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-secondary" />
                  Leveling Up
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Each level requires more XP than the previous</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Higher levels unlock exclusive badges</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Track your progress on the XP Progress bar</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-success mt-0.5 flex-shrink-0" />
                  <span>Consistent activity is the fastest way to level up</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

