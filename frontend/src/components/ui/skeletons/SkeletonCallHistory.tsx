import { SkeletonBase } from './SkeletonBase';

type SkeletonCallHistoryProps = {
  rows?: number;
};

export function SkeletonCallHistory({ rows = 6 }: SkeletonCallHistoryProps) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-4">
          <div className="grid grid-cols-[1fr_100px] items-center gap-3">
            <div className="space-y-2">
              <SkeletonBase width="45%" height={14} />
              <SkeletonBase width="65%" height={12} />
            </div>
            <div className="space-y-2 text-right">
              <SkeletonBase width="100%" height={14} />
              <SkeletonBase width="70%" height={12} className="ml-auto" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
