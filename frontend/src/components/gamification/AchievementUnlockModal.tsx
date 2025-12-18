'use client';

/**
 * Achievement Unlock Instructions Modal
 * 
 * Shows detailed instructions on how to unlock a specific achievement
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, CheckCircle2, Target, Flame, Zap, TrendingUp, ArrowRight } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { gamificationApi } from '@/features/gamification/api';
import { useGamificationStore } from '@/store/gamificationStore';
import { cn } from '@/lib/utils';

interface Achievement {
  code: string;
  title: string;
  description: string;
  rarity: string;
  category: string;
  xp_reward: number;
  unlocked: boolean;
  progress: number;
  max_progress: number;
  criteria: Record<string, any>;
}

interface AchievementUnlockModalProps {
  achievement: Achievement;
  open: boolean;
  onClose: () => void;
  onUnlockComplete?: (achievement: Achievement) => void;
}

function getCriteriaIcon(type: string) {
  switch (type) {
    case 'login_count':
      return <Zap className="w-5 h-5" />;
    case 'streak_days':
      return <Flame className="w-5 h-5" />;
    case 'training_sessions':
      return <Target className="w-5 h-5" />;
    case 'best_score_at_least':
      return <TrendingUp className="w-5 h-5" />;
    default:
      return <Target className="w-5 h-5" />;
  }
}

function getCriteriaInstructions(criteria: Record<string, any>): { title: string; steps: string[]; action?: string } {
  if (!criteria || Object.keys(criteria).length === 0) {
    return {
      title: 'Complete the required action',
      steps: ['Follow the achievement requirements'],
    };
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
        action: 'Start logging in daily',
      };
    case 'streak_days':
      return {
        title: `Maintain a ${threshold}-day streak`,
        steps: [
          'Log in to the application every day',
          'Don\'t miss a day - breaks reset your streak',
          `Keep logging in for ${threshold} consecutive days`,
        ],
        action: 'Start your streak today',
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
        action: 'Start a training session',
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
        action: 'Start training to improve',
      };
    default:
      return {
        title: 'Meet the achievement criteria',
        steps: ['Follow the requirements shown'],
      };
  }
}

export function AchievementUnlockModal({
  achievement,
  open,
  onClose,
  onUnlockComplete,
}: AchievementUnlockModalProps) {
  const [isChecking, setIsChecking] = useState(false);
  const { refreshAchievements } = useGamificationStore();

  const criteria = achievement.criteria || {};
  const instructions = getCriteriaInstructions(criteria);
  const progress = achievement.max_progress > 0 
    ? Math.round((achievement.progress / achievement.max_progress) * 100)
    : 0;

  const handleCheckProgress = async () => {
    setIsChecking(true);
    try {
      // Refresh achievements to check if this one is now unlocked
      await refreshAchievements();
      
      // Check if achievement is now unlocked
      const updatedAchievements = useGamificationStore.getState().achievements;
      const updatedAchievement = updatedAchievements.find(a => a.code === achievement.code);
      
      if (updatedAchievement?.unlocked) {
        onUnlockComplete?.(updatedAchievement);
      } else {
        // Show message that they need to continue
        alert(`Keep going! You're at ${achievement.progress} / ${achievement.max_progress || '?'}. ${instructions.steps[0]}`);
      }
    } catch (error) {
      console.error('Failed to check progress:', error);
      alert('Failed to check progress. Please try again.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
                {getCriteriaIcon(criteria.type)}
              </div>
              <div>
                <DialogTitle className="text-2xl">{achievement.title}</DialogTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  {achievement.description}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>
        </DialogHeader>

        <div className="mt-6 space-y-6">
          {/* Progress Bar */}
          {achievement.max_progress > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Your Progress</span>
                <span className="text-muted-foreground">
                  {achievement.progress} / {achievement.max_progress}
                </span>
              </div>
              <div className="h-3 bg-muted rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.8 }}
                  className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full"
                />
              </div>
              <p className="text-xs text-muted-foreground text-center">
                {progress}% complete
              </p>
            </div>
          )}

          {/* Instructions */}
          <div className="space-y-4">
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              How to Unlock
            </h3>
            <div className="bg-muted/50 rounded-lg p-4 space-y-3">
              <h4 className="font-medium">{instructions.title}</h4>
              <ul className="space-y-2">
                {instructions.steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                    <span className="text-muted-foreground">{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Reward Info */}
          {achievement.xp_reward > 0 && (
            <div className="flex items-center gap-2 p-4 bg-primary/10 rounded-lg">
              <Badge variant="outline" className="text-primary border-primary">
                +{achievement.xp_reward} XP Reward
              </Badge>
              <span className="text-sm text-muted-foreground">
                You&apos;ll earn {achievement.xp_reward} XP when you unlock this achievement
              </span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-4 border-t">
            <Button
              variant="outline"
              onClick={onClose}
              className="flex-1"
            >
              Got it
            </Button>
            {instructions.action && (
              <Button
                onClick={handleCheckProgress}
                disabled={isChecking}
                className="flex-1"
              >
                {isChecking ? 'Checking...' : 'Check Progress'}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

