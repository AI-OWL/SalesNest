'use client';

/**
 * Achievement Celebration Animation
 * 
 * Shows a celebration animation when an achievement is unlocked
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Trophy, Sparkles, Star, Crown, Gem, Award } from 'lucide-react';
import { cn } from '@/lib/utils';
import { colors } from '@/lib/design-tokens';

interface Achievement {
  code: string;
  title: string;
  description: string;
  rarity: string;
  category: string;
  xp_reward: number;
}

interface AchievementCelebrationProps {
  achievement: Achievement;
  onComplete?: () => void;
}

function getRarityIcon(rarity: string) {
  switch (rarity) {
    case 'legendary':
      return <Crown className="w-16 h-16 text-warning" />;
    case 'epic':
      return <Gem className="w-16 h-16 text-secondary" />;
    case 'rare':
      return <Star className="w-16 h-16 text-accent" />;
    default:
      return <Award className="w-16 h-16 text-primary" />;
  }
}

function getRarityColor(rarity: string) {
  switch (rarity) {
    case 'legendary':
      return 'text-warning';
    case 'epic':
      return 'text-secondary';
    case 'rare':
      return 'text-accent';
    default:
      return 'text-primary';
  }
}

export function AchievementCelebration({
  achievement,
  onComplete,
}: AchievementCelebrationProps) {
  const [show, setShow] = useState(true);

  useEffect(() => {
    // Trigger confetti
    const duration = 3000;
    const end = Date.now() + duration;

    const interval = setInterval(() => {
      if (Date.now() > end) {
        clearInterval(interval);
        return;
      }

      confetti({
        particleCount: 3,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: [colors.primary.DEFAULT, colors.secondary.DEFAULT, colors.accent.DEFAULT, colors.success.DEFAULT, colors.chart[5]],
      });
      confetti({
        particleCount: 3,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: [colors.primary.DEFAULT, colors.secondary.DEFAULT, colors.accent.DEFAULT, colors.success.DEFAULT, colors.chart[5]],
      });
    }, 25);

    // Auto-close after animation
    const timer = setTimeout(() => {
      setShow(false);
      onComplete?.();
    }, 4000);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      {show && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center pointer-events-none">
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ type: 'spring', stiffness: 200, damping: 20 }}
            className="relative"
          >
            {/* Glow background */}
            <div className="absolute inset-0 bg-gradient-to-r from-primary via-secondary to-primary rounded-full blur-3xl opacity-50 animate-pulse" />
            
            {/* Main card */}
            <div className="relative bg-gradient-to-br from-surface to-background border-2 border-primary/50 rounded-3xl p-8 shadow-2xl max-w-md mx-4">
              {/* Icon */}
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                className="flex justify-center mb-4"
              >
                <div className={cn(
                  "w-24 h-24 rounded-full flex items-center justify-center",
                  achievement.rarity === 'legendary' && "bg-warning/20",
                  achievement.rarity === 'epic' && "bg-secondary/20",
                  achievement.rarity === 'rare' && "bg-accent/20",
                  !['legendary', 'epic', 'rare'].includes(achievement.rarity) && "bg-primary/20",
                )}>
                  {getRarityIcon(achievement.rarity)}
                </div>
              </motion.div>

              {/* Title */}
              <motion.h2
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className={cn(
                  "text-3xl font-bold text-center mb-2",
                  getRarityColor(achievement.rarity)
                )}
              >
                Achievement Unlocked!
              </motion.h2>

              {/* Achievement name */}
              <motion.h3
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-xl font-semibold text-center mb-2"
              >
                {achievement.title}
              </motion.h3>

              {/* Description */}
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="text-sm text-muted-foreground text-center mb-4"
              >
                {achievement.description}
              </motion.p>

              {/* XP Reward */}
              {achievement.xp_reward > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.6, type: 'spring' }}
                  className="flex items-center justify-center gap-2 p-3 bg-primary/10 rounded-lg"
                >
                  <Sparkles className="w-5 h-5 text-primary" />
                  <span className="font-bold text-primary">
                    +{achievement.xp_reward} XP
                  </span>
                </motion.div>
              )}

              {/* Sparkles around */}
              {[...Array(8)].map((_, i) => {
                const angle = (i / 8) * 360;
                const distance = 100;
                return (
                  <motion.div
                    key={i}
                    initial={{ 
                      x: 0, 
                      y: 0, 
                      opacity: 0, 
                      scale: 0 
                    }}
                    animate={{
                      x: Math.cos((angle * Math.PI) / 180) * distance,
                      y: Math.sin((angle * Math.PI) / 180) * distance,
                      opacity: [0, 1, 0],
                      scale: [0, 1, 0],
                    }}
                    transition={{
                      duration: 2,
                      delay: 0.7 + i * 0.1,
                      repeat: Infinity,
                      repeatDelay: 1,
                    }}
                    className="absolute top-1/2 left-1/2"
                  >
                    <Star className="w-4 h-4 text-warning" />
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

