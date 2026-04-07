import { cn } from '@/lib/utils';

/**
 * Matches Training Hub / Train on Leads width: max-w-[min(100%,92rem)] + responsive padding.
 */
export function PageContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-[min(100%,92rem)] px-6 py-6 not-italic font-sans lg:px-8 lg:py-8',
        className,
      )}
    >
      {children}
    </div>
  );
}
