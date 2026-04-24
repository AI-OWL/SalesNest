'use client';

import { cn } from '@/lib/utils';

interface ProgressRingProps {
  completed: number;
  total: number;
  size?: number;
  className?: string;
}

export function ProgressRing({
  completed,
  total,
  size = 120,
  className,
}: ProgressRingProps) {
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? completed / total : 0;
  const strokeDashoffset = circumference * (1 - progress);

  const getColor = () => {
    if (completed <= 2) return 'text-amber-600 dark:text-amber-400';
    if (completed <= 5) return 'text-warning';
    return 'text-success';
  };

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)}>
      <svg width={size} height={size} className="-rotate-90">
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted/30"
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={cn('transition-all duration-700 ease-out', getColor())}
        />
      </svg>
      {/* Center text */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-foreground">
          {completed}/{total}
        </span>
        <span className="text-xs text-muted-foreground">complete</span>
      </div>
    </div>
  );
}
