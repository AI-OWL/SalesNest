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
        className="pointer-events-none absolute inset-x-0 top-0 h-[min(480px,52vh)] bg-gradient-to-b from-[color:var(--sn-dash-brand)]/[0.07] via-[color:var(--sn-dash-brand)]/[0.04] to-transparent dark:from-[color:var(--sn-dash-brand)]/[0.14] dark:via-[color:var(--sn-dash-brand)]/[0.08]"
        aria-hidden
      />
      <div className={cn(HATCH_LEARN_DASHBOARD_INNER, innerClassName)}>{children}</div>
    </div>
  );
}
