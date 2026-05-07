import { SkeletonBase } from './SkeletonBase';

type SkeletonLeaderboardProps = {
  rows?: number;
};

export function SkeletonLeaderboard({ rows = 10 }: SkeletonLeaderboardProps) {
  return (
    <div className="rounded-xl bg-[color:var(--s3)]/25 p-4 space-y-3 dark:bg-black/20">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-[60px_1fr_90px] items-center gap-3">
          <div className="flex items-center gap-2">
            <SkeletonBase width={18} height={12} />
            <SkeletonBase width={28} height={28} borderRadius={999} />
          </div>
          <SkeletonBase height={14} width="70%" />
          <SkeletonBase height={14} width="55%" className="ml-auto" />
        </div>
      ))}
    </div>
  );
}
