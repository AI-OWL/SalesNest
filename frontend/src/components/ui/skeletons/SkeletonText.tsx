import { SkeletonBase } from './SkeletonBase';

type SkeletonTextProps = {
  lines?: number;
  lastLineWidth?: string;
  fontSize?: number;
  className?: string;
};

export function SkeletonText({
  lines = 3,
  lastLineWidth = '60%',
  fontSize = 14,
  className,
}: SkeletonTextProps) {
  const lineHeight = Math.max(10, Math.round(fontSize * 0.9));
  return (
    <div className={className}>
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonBase
          key={i}
          height={lineHeight}
          width={i === lines - 1 ? lastLineWidth : '100%'}
          className={i > 0 ? 'mt-2' : ''}
        />
      ))}
    </div>
  );
}
