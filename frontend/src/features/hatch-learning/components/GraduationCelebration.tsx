'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Trophy, Star, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface GraduationCelebrationProps {
  courseName: string;
  stats: {
    completedModules: number;
    totalModules: number;
    totalTimeSeconds: number;
  };
  onContinue: () => void;
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function GraduationCelebration({
  courseName,
  stats,
  onContinue,
}: GraduationCelebrationProps) {
  useEffect(() => {
    import('canvas-confetti').then((mod) => {
      const fire = mod.default;
      fire({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.6 },
      });
    });
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm"
    >
      <div className="relative mx-4 w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-elevated">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
          className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-gold shadow-glow"
        >
          <Trophy className="w-8 h-8 text-primary-foreground" />
        </motion.div>

        <h2 className="text-2xl font-bold text-foreground mb-1">
          Congratulations!
        </h2>
        <p className="text-muted-foreground mb-6">
          You have graduated from <span className="font-semibold text-foreground">{courseName}</span>
        </p>

        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="rounded-lg bg-muted p-3">
            <Star className="w-5 h-5 text-warning mx-auto mb-1" />
            <p className="text-lg font-bold text-foreground">
              {stats.completedModules}/{stats.totalModules}
            </p>
            <p className="text-xs text-muted-foreground">Modules</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <Trophy className="w-5 h-5 text-primary mx-auto mb-1" />
            <p className="text-lg font-bold text-foreground">100%</p>
            <p className="text-xs text-muted-foreground">Complete</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <Clock className="w-5 h-5 text-accent mx-auto mb-1" />
            <p className="text-lg font-bold text-foreground">
              {formatDuration(stats.totalTimeSeconds)}
            </p>
            <p className="text-xs text-muted-foreground">Total Time</p>
          </div>
        </div>

        <Button onClick={onContinue} className="w-full gap-2">
          Enter SalesNest
        </Button>
      </div>
    </motion.div>
  );
}
