import { SkeletonBase } from './SkeletonBase';
import { SkeletonText } from './SkeletonText';

type SkeletonCardProps = {
  showAvatar?: boolean;
  avatarSize?: number;
  lines?: number;
};

export function SkeletonCard({
  showAvatar = true,
  avatarSize = 40,
  lines = 2,
}: SkeletonCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        {showAvatar ? <SkeletonBase width={avatarSize} height={avatarSize} borderRadius={999} /> : null}
        <div className="flex-1">
          <SkeletonText lines={lines} lastLineWidth="72%" />
        </div>
      </div>
    </div>
  );
}
