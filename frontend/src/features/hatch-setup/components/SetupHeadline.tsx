import { cn } from '@/lib/utils';

export function SetupHeadline({
  children,
  className,
  as: Tag = 'h1',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'h1' | 'h2';
}) {
  return (
    <Tag
      className={cn(
        'font-semibold tracking-tight text-foreground',
        'text-2xl sm:text-3xl',
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Slightly larger centered hero — still below old 52px spec; aligns with dashboard density */
export function SetupHeroHeadline({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h1
      className={cn(
        'text-center font-semibold tracking-tight text-foreground',
        'text-2xl sm:text-3xl lg:text-4xl',
        className,
      )}
    >
      {children}
    </h1>
  );
}
