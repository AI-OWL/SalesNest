'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { getCrmEnrichmentStatus } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

const CRM_SKIP = 'hatch_crm_deal_insights_dismissed';

const STEP_META = [
  { path: '/hatch/setup/dna', label: 'DNA', key: 'company_dna' as const },
  { path: '/hatch/setup/crm-enrichment', label: 'Deals', key: 'crm_deal_insights' as const },
  { path: '/hatch/setup/configure', label: 'Training', key: 'training_config' as const },
  { path: '/hatch/setup/course', label: 'Course', key: 'generate_curriculum' as const },
  { path: '/hatch/setup/invite', label: 'Invite', key: 'invite_new_hires' as const },
] as const;

export function HatchSetupProgressBar() {
  const pathname = usePathname() || '';
  const { checklist, fetchChecklist } = useHatchAdminStore();
  const [crmComplete, setCrmComplete] = useState(false);
  const [crmSkipped, setCrmSkipped] = useState(false);

  useEffect(() => { fetchChecklist(); }, [fetchChecklist]);

  useEffect(() => {
    let on = true;
    void (async () => {
      const r = await getCrmEnrichmentStatus();
      if (!on) return;
      if (r.data && !r.error) setCrmComplete(r.data.status === 'complete');
    })();
    try { setCrmSkipped(typeof localStorage !== 'undefined' && localStorage.getItem(CRM_SKIP) === '1'); } catch { setCrmSkipped(false); }
    return () => { on = false; };
  }, [pathname]);

  const activeIndex = STEP_META.findIndex((s) => pathname.startsWith(s.path));
  const ix = activeIndex >= 0 ? activeIndex : 0;

  const doneForStep = (key: (typeof STEP_META)[number]['key']) => {
    if (key === 'crm_deal_insights') return crmComplete || crmSkipped;
    return checklist?.items?.find((c) => c.key === key)?.completed ?? false;
  };

  const current = STEP_META[ix];
  const isCrmCurrent = current.key === 'crm_deal_insights';

  return (
    <nav className="w-full" aria-label="Setup steps">
      {/* Step label row */}
      <div className="mb-3 flex items-baseline justify-between gap-2 text-xs">
        <p className="text-muted-foreground tabular-nums">Step {ix + 1} of {STEP_META.length}</p>
        <p className="font-medium text-foreground truncate">
          {current.label}{isCrmCurrent ? <span className="ml-1 font-normal text-muted-foreground">(opt)</span> : null}
        </p>
      </div>

      {/* Pill segments — onboarding style */}
      <div className="flex w-full items-center gap-1.5" role="list" aria-label="Setup steps">
        {STEP_META.map((step) => {
          const active = pathname.startsWith(step.path);
          const done = doneForStep(step.key);
          const isCrm = step.key === 'crm_deal_insights';
          const skippedOpt = isCrm && crmSkipped && !crmComplete;

          let a11y: string;
          if (active) a11y = `${step.label} — current step`;
          else if (done && skippedOpt) a11y = `${step.label} — skipped (optional)`;
          else if (done) a11y = `${step.label} — completed`;
          else a11y = `${step.label} — not started`;

          return (
            <Link
              key={step.path}
              href={step.path}
              role="listitem"
              aria-label={a11y}
              aria-current={active ? 'step' : undefined}
              title={a11y}
              className={cn(
                'flex-1 py-1 select-none',
                'rounded outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              )}
            >
              <span
                className={cn(
                  'block h-[3px] w-full rounded-full transition-all duration-200',
                  active && 'bg-foreground/80',
                  done && !active && (skippedOpt ? 'bg-muted-foreground/25' : 'bg-foreground/30'),
                  !active && !done && 'bg-border',
                )}
                aria-hidden
              />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Minimal wrapper — just provides spacing, no border/card.
 * Matches onboarding flow where progress sits directly in the page.
 */
export function HatchSetupWizardFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('w-full', className)}>
      {children}
    </div>
  );
}