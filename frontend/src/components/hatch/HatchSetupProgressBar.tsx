'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, ChevronRight, Minus } from 'lucide-react';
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

/**
 * Single-row setup progress — one typographic line, no duplicate bars.
 */
export function HatchSetupProgressBar() {
  const pathname = usePathname() || '';
  const { checklist, fetchChecklist } = useHatchAdminStore();
  const [crmComplete, setCrmComplete] = useState(false);
  const [crmSkipped, setCrmSkipped] = useState(false);

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  useEffect(() => {
    let on = true;
    void (async () => {
      const r = await getCrmEnrichmentStatus();
      if (!on) return;
      if (r.data && !r.error) {
        setCrmComplete(r.data.status === 'complete');
      }
    })();
    try {
      setCrmSkipped(typeof localStorage !== 'undefined' && localStorage.getItem(CRM_SKIP) === '1');
    } catch {
      setCrmSkipped(false);
    }
    return () => {
      on = false;
    };
  }, [pathname]);

  const activeIndex = STEP_META.findIndex((s) => pathname.startsWith(s.path));
  const ix = activeIndex >= 0 ? activeIndex : 0;

  const doneForStep = (key: (typeof STEP_META)[number]['key']) => {
    if (key === 'crm_deal_insights') {
      if (crmComplete) return true;
      if (crmSkipped) return true;
      return false;
    }
    return checklist?.items?.find((c) => c.key === key)?.completed ?? false;
  };

  return (
    <nav className="w-full max-w-2xl" aria-label="Setup steps">
      <p className="sr-only">
        Step {ix + 1} of {STEP_META.length}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-y-1.5 text-[13px] leading-tight sm:gap-y-0">
        {STEP_META.map((step, i) => {
          const active = pathname.startsWith(step.path);
          const done = doneForStep(step.key) && !active;
          const isCrm = step.key === 'crm_deal_insights';
          const neutralSkip = isCrm && crmSkipped && !crmComplete;
          return (
            <Fragment key={step.path}>
              {i > 0 && (
                <ChevronRight
                  className="mx-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/35 sm:mx-1"
                  aria-hidden
                />
              )}
              <Link
                href={step.path}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'inline-flex min-h-[1.5rem] max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors',
                  active &&
                    'font-semibold text-foreground underline decoration-border decoration-1 underline-offset-[6px]',
                  done && !active && !neutralSkip && 'text-muted-foreground hover:text-foreground/90',
                  neutralSkip && !active && 'text-muted-foreground/80',
                  !active && !done && !neutralSkip && 'text-muted-foreground/70 hover:text-foreground/80',
                )}
              >
                {done && !neutralSkip ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={2.5} aria-hidden />
                ) : neutralSkip ? (
                  <Minus className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" strokeWidth={2} aria-hidden />
                ) : active ? (
                  <span className="text-muted-foreground/80 tabular-nums">{i + 1}.</span>
                ) : (
                  <span className="tabular-nums text-muted-foreground/50">{i + 1}.</span>
                )}
                <span className="min-w-0 break-words">
                  {step.label}
                  {isCrm ? (
                    <span className="ml-0.5 font-normal text-[10px] text-muted-foreground/90">(opt)</span>
                  ) : null}
                </span>
              </Link>
            </Fragment>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Light frame around the step row — kept minimal.
 */
export function HatchSetupWizardFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'mb-8 w-full max-w-2xl rounded-xl border border-border/60 bg-card/40 px-3 py-3 sm:px-4 sm:py-3.5',
        className,
      )}
    >
      {children}
    </div>
  );
}
