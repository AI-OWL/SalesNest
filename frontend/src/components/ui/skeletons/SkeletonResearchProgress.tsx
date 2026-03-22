'use client';

import { useEffect, useState } from 'react';
import { SkeletonBase } from './SkeletonBase';

type SkeletonResearchProgressProps = {
  sourceCount?: number;
  className?: string;
};

export function SkeletonResearchProgress({
  sourceCount = 0,
  className,
}: SkeletonResearchProgressProps) {
  const [animatedSources, setAnimatedSources] = useState(sourceCount);

  useEffect(() => {
    if (animatedSources >= sourceCount) return;
    const id = setInterval(() => {
      setAnimatedSources((prev) => Math.min(sourceCount, prev + 1));
    }, 80);
    return () => clearInterval(id);
  }, [animatedSources, sourceCount]);

  return (
    <div className={className}>
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <SkeletonBase width="35%" height={14} />
          <span className="text-xs text-muted-foreground">Sources: {animatedSources}</span>
        </div>
        <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
          <div className="h-full w-1/3 bg-primary animate-pulse motion-reduce:animate-none" />
        </div>
        <SkeletonBase width="70%" height={12} />
      </div>
    </div>
  );
}
