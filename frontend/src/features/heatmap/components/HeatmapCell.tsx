'use client';

/**
 * HeatmapCell - Individual cell in the heatmap grid
 */
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, AlertCircle } from 'lucide-react';

interface HeatmapCellProps {
  score: number; // 0-100
  delta?: number | null;
  sampleSize: number;
  onClick?: () => void;
  className?: string;
}

export function HeatmapCell({
  score,
  delta,
  sampleSize,
  onClick,
  className,
}: HeatmapCellProps) {
  // Color mapping based on score
  const getColorClass = (score: number) => {
    if (score <= 40) {
      return 'bg-red-500/15 border-red-600/25 text-red-700 dark:bg-red-500/20 dark:border-red-500/30 dark:text-red-400';
    }
    if (score <= 60) {
      return 'bg-orange-500/15 border-orange-600/25 text-orange-800 dark:bg-orange-500/20 dark:border-orange-500/30 dark:text-orange-400';
    }
    if (score <= 80) {
      return 'bg-amber-500/15 border-amber-600/25 text-amber-800 dark:bg-yellow-500/20 dark:border-yellow-500/30 dark:text-yellow-400';
    }
    return 'bg-emerald-500/15 border-emerald-600/25 text-emerald-800 dark:bg-green-500/20 dark:border-green-500/30 dark:text-green-400';
  };

  const colorClass = getColorClass(score);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={cn(
        'relative rounded-lg border p-3 cursor-pointer transition-all duration-200',
        colorClass,
        onClick && 'hover:shadow-lg hover:border-opacity-50',
        className
      )}
    >
      {/* Score */}
      <div className="text-2xl font-bold mb-1">{Math.round(score)}</div>

      {/* Delta indicator */}
      {delta !== null && delta !== undefined && (
        <div className="flex items-center gap-1 text-xs">
          {delta > 0 ? (
            <TrendingUp className="w-3 h-3 text-emerald-700 dark:text-green-400" />
          ) : delta < 0 ? (
            <TrendingDown className="w-3 h-3 text-red-700 dark:text-red-400" />
          ) : null}
          {delta !== 0 && (
            <span className={delta > 0 ? 'text-emerald-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}>
              {delta > 0 ? '+' : ''}
              {Math.round(delta)}
            </span>
          )}
        </div>
      )}

      {/* Sample size indicator */}
      {sampleSize < 5 && (
        <div className="absolute top-1 right-1" title="Low sample size">
          <AlertCircle className="w-3 h-3 text-muted-foreground" />
        </div>
      )}

      {/* Shimmer effect on update */}
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
        initial={{ x: '-100%' }}
        animate={{ x: '100%' }}
        transition={{ duration: 0.5, repeat: Infinity, repeatDelay: 3 }}
      />
    </motion.div>
  );
}

