'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ProgressRing } from './ProgressRing';
import { ChecklistItem } from './ChecklistItem';

export function HatchChecklistSidebar() {
  const pathname = usePathname();
  const { checklist, loading, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  if (loading && !checklist) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-[120px] w-[120px] rounded-full bg-muted mx-auto" />
        <div className="space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-10 bg-muted rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (!checklist) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold text-foreground">Setup Checklist</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Complete all steps to activate Hatch
        </p>
      </div>

      {/* Progress Ring */}
      <div className="flex justify-center">
        <ProgressRing
          completed={checklist.completed_count}
          total={checklist.total_count}
        />
      </div>

      {/* Checklist Items */}
      <div className="space-y-1">
        {checklist.items.map((item) => {
          const isActive =
            pathname === item.route ||
            (pathname === '/hatch/admin' && item.order === 1 && !checklist.all_completed) ||
            (pathname === '/dashboard' && item.order === 1 && !checklist.all_completed);

          return (
            <ChecklistItem
              key={item.key}
              label={item.label}
              completed={item.completed}
              active={isActive}
              route={item.route}
              order={item.order}
            />
          );
        })}
      </div>

      {/* Completion status */}
      {checklist.all_completed && (
        <div className="p-3 rounded-lg bg-success/10 border border-success/30">
          <p className="text-sm font-medium text-success">
            All steps complete! You can now invite reps.
          </p>
        </div>
      )}
    </div>
  );
}
