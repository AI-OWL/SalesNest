'use client';

import { useEffect, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ProgressRing } from './ProgressRing';
import { ChecklistItem } from './ChecklistItem';

type DisplayItem = {
  key: string;
  label: string;
  completed: boolean;
  active: boolean;
  route: string;
  order: number;
};

export function HatchChecklistSidebar() {
  const pathname = usePathname() ?? '';
  const { checklist, loading, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  if (loading && !checklist) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-[120px] w-[120px] rounded-full bg-muted mx-auto" />
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-10 bg-muted rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  if (!checklist) return null;

  const displayItems: DisplayItem[] = useMemo(() => {
    const sorted = [...checklist.items].sort((a, b) => a.order - b.order);
    return sorted.map((it) => ({
      key: it.key,
      label: it.label,
      completed: it.completed,
      active: pathname === it.route || (pathname === `/hatch/admin` && it.order === 1 && !checklist.all_completed),
      route: it.route,
      order: it.order,
    }));
  }, [checklist, pathname]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-foreground">Setup Checklist</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Configure training and create a course. Company DNA and other program items are in the
          left navigation.
        </p>
      </div>

      <div className="flex justify-center">
        <ProgressRing
          completed={checklist.completed_count}
          total={checklist.total_count}
        />
      </div>

      <div className="space-y-1">
        {displayItems.map((item, index) => (
          <ChecklistItem
            key={item.key}
            label={item.label}
            completed={item.completed}
            active={item.active}
            route={item.route}
            order={index + 1}
          />
        ))}
      </div>

      {checklist.all_completed && (
        <div className="p-3 rounded-lg bg-success/10 border border-success/30">
          <p className="text-sm font-medium text-success">
            Setup complete — your training program and course are ready. Invite reps from Program
            team when you are ready.
          </p>
        </div>
      )}
    </div>
  );
}
