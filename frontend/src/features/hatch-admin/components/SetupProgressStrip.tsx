'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { legacyPath } from '@/features/admin-portal/routes';
import { ChevronRight, CheckCircle2 } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { cn } from '@/lib/utils';

/**
 * Compact Stripe/Jira-style setup progress strip.
 * Shown only when setup is incomplete; lets users see progress and jump to any step.
 */
export function SetupProgressStrip() {
  const pathname = legacyPath(usePathname() ?? '');
  const { checklist, fetchChecklist } = useHatchAdminStore();
  const setupCompleted = checklist?.all_completed ?? false;
  const completedCount = checklist?.completed_count ?? 0;
  const totalCount = checklist?.total_count ?? 2;
  const nextStep = checklist?.items?.find((i) => !i.completed);

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  if (setupCompleted || !checklist) return null;

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 py-2 px-4 rounded-lg border bg-card',
        'border-primary/20 bg-primary/5'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className="text-sm font-medium text-foreground">
            {completedCount} of {totalCount} complete
          </span>
          <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{ width: `${totalCount ? (completedCount / totalCount) * 100 : 0}%` }}
            />
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-1 overflow-x-auto">
          {checklist.items.map((item) => (
            <Link
              key={item.key}
              href={item.route}
              className={cn(
                'flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors',
                pathname === item.route
                  ? 'bg-primary/20 text-primary'
                  : item.completed
                    ? 'text-muted-foreground hover:text-foreground'
                    : 'text-foreground/80 hover:bg-muted/50'
              )}
            >
              {item.completed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-success flex-shrink-0" />
              ) : (
                <span className="w-3.5 h-3.5 rounded-full border border-current flex-shrink-0" />
              )}
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>
      {nextStep && (
        <Link
          href={nextStep.route}
          className="flex items-center gap-1 text-sm font-medium text-primary hover:text-primary/90 flex-shrink-0"
        >
          Resume
          <ChevronRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
