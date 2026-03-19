import { SkeletonBase } from './SkeletonBase';

type SkeletonStatsProps = {
  count?: number;
};

export function SkeletonStats({ count = 4 }: SkeletonStatsProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-2">
          <SkeletonBase width="40%" height={11} />
          <SkeletonBase width="65%" height={20} />
        </div>
      ))}
    </div>
  );
}
