'use client';

/**
 * Achievement Category Modal
 * 
 * Shows all achievements in a specific category with unlock criteria
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Trophy, Target, Flame, Zap, TrendingUp, Award, Star, Crown, Gem } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { AchievementCard } from './AchievementCard';
import { AchievementUnlockModal } from './AchievementUnlockModal';
import { AchievementCelebration } from './AchievementCelebration';
import { cn } from '@/lib/utils';

interface Achievement {
  code: string;
  title: string;
  description: string;
  rarity: string;
  category: string;
  icon?: string | null;
  xp_reward: number;
  unlocked: boolean;
  unlocked_at?: string | null;
  progress: number;
  max_progress: number;
  criteria: Record<string, any>;
}

interface AchievementCategoryModalProps {
  open: boolean;
  onClose: () => void;
  category: 'all' | 'streak' | 'training' | 'performance' | 'login';
  achievements: Achievement[];
  onAchievementUnlocked?: (achievement: Achievement) => void;
}

const categoryInfo = {
  all: { label: 'All Achievements', icon: Trophy, color: 'success' },
  streak: { label: 'Streak Achievements', icon: Flame, color: 'warning' },
  training: { label: 'Training Achievements', icon: Target, color: 'primary' },
  performance: { label: 'Performance Achievements', icon: TrendingUp, color: 'success' },
  login: { label: 'Login Achievements', icon: Zap, color: 'accent' },
};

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

function formatCriteria(criteria: Record<string, any>): string {
  if (!criteria || Object.keys(criteria).length === 0) {
    return 'Complete the required action';
  }

  const type = criteria.type;
  const threshold = criteria.threshold;

  switch (type) {
    case 'login_count':
      return `Log in ${threshold} time${threshold !== 1 ? 's' : ''}`;
    case 'streak_days':
      return `Maintain a ${threshold}-day streak`;
    case 'training_sessions':
      return `Complete ${threshold} training session${threshold !== 1 ? 's' : ''}`;
    case 'best_score_at_least':
      return `Achieve a score of ${threshold} or higher in a training session`;
    default:
      return `Meet the criteria: ${JSON.stringify(criteria)}`;
  }
}

export function AchievementCategoryModal({
  open,
  onClose,
  category,
  achievements,
  onAchievementUnlocked,
}: AchievementCategoryModalProps) {
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebratedAchievement, setCelebratedAchievement] = useState<Achievement | null>(null);

  const categoryData = categoryInfo[category];
  const filteredAchievements = category === 'all' 
    ? achievements 
    : achievements.filter(a => a.category === category);

  const unlockedCount = filteredAchievements.filter(a => a.unlocked).length;
  const totalCount = filteredAchievements.length;

  const handleUnlockClick = (achievement: Achievement) => {
    if (achievement.unlocked) return;
    setSelectedAchievement(achievement);
  };

  const handleUnlockComplete = (achievement: Achievement) => {
    setSelectedAchievement(null);
    setCelebratedAchievement(achievement);
    setShowCelebration(true);
    onAchievementUnlocked?.(achievement);
    
    // Auto-close celebration after animation
    setTimeout(() => {
      setShowCelebration(false);
      setCelebratedAchievement(null);
    }, 4000);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden bg-gradient-surface border-white/10 p-0">
          <div className="overflow-y-auto max-h-[90vh] scrollbar-hide px-6 py-4">
            <DialogHeader className="sticky top-0 bg-gradient-surface z-10 pb-4 border-b border-border/50 mb-4">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-12 h-12 rounded-xl flex items-center justify-center",
                  categoryData.color === 'warning' && "bg-warning/20",
                  categoryData.color === 'primary' && "bg-primary/20",
                  categoryData.color === 'success' && "bg-success/20",
                  categoryData.color === 'accent' && "bg-accent/20",
                )}>
                  <categoryData.icon className={cn(
                    "w-6 h-6",
                    categoryData.color === 'warning' && "text-warning",
                    categoryData.color === 'primary' && "text-primary",
                    categoryData.color === 'success' && "text-success",
                    categoryData.color === 'accent' && "text-accent",
                  )} />
                </div>
                <div>
                  <DialogTitle className="text-2xl">{categoryData.label}</DialogTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {unlockedCount} of {totalCount} unlocked
                  </p>
                </div>
              </div>
            </DialogHeader>

            <div className="mt-6 space-y-4">
            {filteredAchievements.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <categoryData.icon className="w-16 h-16 mx-auto mb-4 opacity-50" />
                <p className="font-medium">No achievements in this category</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAchievements.map((achievement, idx) => (
                  <motion.div
                    key={achievement.code}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                  >
                    <div
                      className={cn(
                        "relative p-4 rounded-xl border-2 transition-all cursor-pointer",
                        achievement.unlocked
                          ? "border-primary/50 bg-primary/5 hover:border-primary/70"
                          : "border-border bg-surface hover:border-primary/30"
                      )}
                      onClick={() => handleUnlockClick(achievement)}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {achievement.unlocked ? (
                            <Trophy className="w-5 h-5 text-warning" />
                          ) : (
                            <Lock className="w-5 h-5 text-muted-foreground" />
                          )}
                          <h3 className={cn(
                            "font-semibold",
                            achievement.unlocked ? "text-foreground" : "text-muted-foreground"
                          )}>
                            {achievement.title}
                          </h3>
                        </div>
                        {getRarityIcon(achievement.rarity)}
                      </div>

                      <p className="text-sm text-muted-foreground mb-3">
                        {achievement.description}
                      </p>

                      {!achievement.unlocked && (
                        <div className="space-y-2">
                          <div className="text-xs font-medium text-foreground">
                            How to unlock:
                          </div>
                          <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                            {formatCriteria(achievement.criteria)}
                          </div>
                          {achievement.max_progress > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-muted-foreground">Progress</span>
                                <span className="font-medium">
                                  {achievement.progress} / {achievement.max_progress}
                                </span>
                              </div>
                              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${(achievement.progress / achievement.max_progress) * 100}%` }}
                                  className="h-full bg-primary rounded-full"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {achievement.unlocked && achievement.unlocked_at && (
                        <div className="text-xs text-muted-foreground mt-2">
                          Unlocked {new Date(achievement.unlocked_at).toLocaleDateString()}
                        </div>
                      )}

                      {achievement.xp_reward > 0 && (
                        <Badge variant="outline" className="mt-2">
                          +{achievement.xp_reward} XP
                        </Badge>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Unlock Instructions Modal */}
      {selectedAchievement && (
        <AchievementUnlockModal
          achievement={selectedAchievement}
          open={!!selectedAchievement}
          onClose={() => setSelectedAchievement(null)}
          onUnlockComplete={handleUnlockComplete}
        />
      )}

      {/* Celebration Animation */}
      {showCelebration && celebratedAchievement && (
        <AchievementCelebration
          achievement={celebratedAchievement}
          onComplete={() => setShowCelebration(false)}
        />
      )}
    </>
  );
}

