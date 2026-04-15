'use client';

import { cn } from '@/lib/utils';
import { HATCH_LEARN_DASHBOARD_INNER } from '@/lib/hatchLearnDashboardChrome';

export function HatchLearnDashboardShell({
  children,
  className,
  innerClassName,
}: {
  children: React.ReactNode;
  className?: string;
  /** Extra classes on the content column inside the gradient wash. */
  innerClassName?: string;
}) {
  return (
    <div
      className={cn(
        'sn-dashboard relative flex min-h-full min-w-0 flex-1 flex-col overflow-x-hidden bg-background font-sans not-italic',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[min(480px,52vh)] bg-gradient-to-b from-primary/8 via-fuchsia-500/5 to-transparent dark:from-primary/18 dark:via-fuchsia-500/10"
        aria-hidden
      />
      <div className={cn(HATCH_LEARN_DASHBOARD_INNER, innerClassName)}>{children}</div>
    </div>
  );
}
