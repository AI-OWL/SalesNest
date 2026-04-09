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
      className={cn('text-[26px] font-bold leading-tight tracking-tight', className)}
      style={{ color: 'var(--sn-dash-text-primary, hsl(var(--foreground)))' }}
    >
      {children}
    </Tag>
  );
}

/** Slightly larger than page title — aligns with home dashboard stat / emphasis scale (~28–30px) */
export function SetupHeroHeadline({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <h1
      className={cn(
        'text-center text-[28px] font-bold leading-tight tracking-tight sm:text-[30px]',
        className,
      )}
      style={{ color: 'var(--sn-dash-text-primary, hsl(var(--foreground)))' }}
    >
      {children}
    </h1>
  );
}
