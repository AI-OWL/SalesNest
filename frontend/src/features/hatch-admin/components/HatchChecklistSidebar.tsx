'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { getCrmEnrichmentStatus } from '@/features/hatch-admin/api';
import { ProgressRing } from './ProgressRing';
import { ChecklistItem } from './ChecklistItem';

const CRM_SKIP = 'hatch_crm_deal_insights_dismissed';

type DisplayItem = {
  key: string;
  label: string;
  completed: boolean;
  active: boolean;
  route: string;
  order: number;
  badge?: string;
  neutral?: boolean;
};

export function HatchChecklistSidebar() {
  const pathname = usePathname() ?? '';
  const { checklist, loading, fetchChecklist } = useHatchAdminStore();
  const [crmSt, setCrmSt] = useState<string | null>(null);
  const [crmSkipped, setCrmSkipped] = useState(false);

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  useEffect(() => {
    void (async () => {
      const r = await getCrmEnrichmentStatus();
      if (r.data && !r.error) {
        setCrmSt(r.data.status);
      }
    })();
    try {
      setCrmSkipped(typeof localStorage !== 'undefined' && localStorage.getItem(CRM_SKIP) === '1');
    } catch {
      setCrmSkipped(false);
    }
  }, [pathname]);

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

  const crmEnrichmentRoute = pathname.startsWith('/hatch/setup')
    ? '/hatch/setup/crm-enrichment'
    : '/hatch/admin/crm-enrichment';

  const displayItems: DisplayItem[] = useMemo(() => {
    const sorted = [...checklist.items].sort((a, b) => a.order - b.order);
    const out: DisplayItem[] = [];
    for (const it of sorted) {
      const isActive = pathname === it.route || (pathname === `/hatch/admin` && it.order === 1 && !checklist.all_completed);
      out.push({
        key: it.key,
        label: it.label,
        completed: it.completed,
        active: isActive,
        route: it.route,
        order: it.order,
      });
      if (it.key === 'company_dna') {
        const complete = crmSt === 'complete';
        const neutral = !complete && crmSkipped;
        out.push({
          key: 'crm_deal_insights',
          label: 'Deal insights',
          completed: complete || neutral,
          active: pathname === crmEnrichmentRoute,
          route: crmEnrichmentRoute,
          order: it.order + 0.5,
          badge: 'optional',
          neutral,
        });
      }
    }
    return out;
  }, [checklist, pathname, crmSt, crmSkipped, crmEnrichmentRoute]);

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
        {displayItems.map((item, index) => {
          return (
            <ChecklistItem
              key={item.key}
              label={item.label}
              completed={item.completed}
              active={item.active}
              route={item.route}
              order={index + 1}
              badge={item.badge}
              neutral={item.neutral}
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
