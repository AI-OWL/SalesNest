import { cn } from '@/lib/utils';

type SkeletonBaseProps = {
  width?: number | string;
  height?: number | string;
  borderRadius?: number | string;
  className?: string;
};

export function SkeletonBase({
  width = '100%',
  height = 16,
  borderRadius = 8,
  className,
}: SkeletonBaseProps) {
  return (
    <div
      className={cn(
        'bg-muted/80 animate-pulse motion-reduce:animate-none',
        className
      )}
      style={{ width, height, borderRadius }}
      aria-hidden
    />
  );
}
