import { SkeletonBase } from './SkeletonBase';
import { SkeletonText } from './SkeletonText';

type SkeletonPersonaCardProps = {
  showAvatar?: boolean;
  showOceanBars?: boolean;
  showStats?: boolean;
};

export function SkeletonPersonaCard({
  showAvatar = true,
  showOceanBars = true,
  showStats = true,
}: SkeletonPersonaCardProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-start gap-3">
        {showAvatar ? <SkeletonBase width={64} height={64} borderRadius={999} /> : null}
        <div className="flex-1">
          <SkeletonText lines={2} lastLineWidth="50%" />
        </div>
      </div>

      {showOceanBars ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="grid grid-cols-[20px_1fr_40px] gap-2 items-center">
              <SkeletonBase width={14} height={10} />
              <SkeletonBase width="100%" height={8} borderRadius={999} />
              <SkeletonBase width={30} height={10} />
            </div>
          ))}
        </div>
      ) : null}

      {showStats ? (
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <SkeletonBase width="45%" height={10} />
              <SkeletonBase width="80%" height={14} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
