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
        'text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-[26px]',
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Slightly larger than page title , aligns with home dashboard stat / emphasis scale (~28 to 30px) */
export function SetupHeroHeadline({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h1
      className={cn(
        'text-center text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[30px]',
        className,
      )}
    >
      {children}
    </h1>
  );
}
