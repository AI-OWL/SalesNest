import { cn } from '@/lib/utils';

type Size = 32 | 40 | 48 | 64;

const sizeClass: Record<Size, string> = {
  32: 'h-8 w-8 min-h-8 min-w-8 text-sm',
  40: 'h-10 w-10 min-h-10 min-w-10 text-base',
  48: 'h-12 w-12 min-h-12 min-w-12 text-lg',
  64: 'h-16 w-16 min-h-16 min-w-16 text-2xl',
};

export function IconCircle({
  children,
  size = 40,
  className,
  filled,
}: {
  children: React.ReactNode;
  size?: Size;
  className?: string;
  /** Filled circle (e.g. active / success state) */
  filled?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full border-2',
        sizeClass[size],
        filled
          ? 'border-foreground bg-foreground text-background'
          : 'border-border bg-transparent text-muted-foreground',
        className,
      )}
    >
      {children}
    </div>
  );
}
