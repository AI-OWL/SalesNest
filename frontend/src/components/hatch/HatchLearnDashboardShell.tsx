'use client';

import { ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import { cn } from '@/lib/utils';

/**
 * Learner dashboard shell , same scroll/flex contract as admin `WorkspaceDashboard`
 * (requires AppShell `enterpriseFrame` on rep routes).
 */
export function HatchLearnDashboardShell({
  children,
  className,
  innerClassName,
}: {
  children: React.ReactNode;
  className?: string;
  /** Extra classes on the inner content column. */
  innerClassName?: string;
}) {
  return (
    <div
      className={cn(
        'page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]',
        ENTERPRISE_PAGE_TYPOGRAPHY,
        className,
      )}
    >
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-7 pb-7 pt-0',
          innerClassName,
        )}
      >
        <div className={cn('mx-auto flex w-full flex-col gap-[14px]', WORKSPACE_CONTENT_MAX)}>
          {children}
        </div>
      </div>
    </div>
  );
}
