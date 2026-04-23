'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { cn } from '@/lib/utils';

const STEP_META = [
  { path: '/hatch/setup/dna', label: 'DNA', key: 'company_dna' as const },
  { path: '/hatch/setup/configure', label: 'Training', key: 'training_config' as const },
  { path: '/hatch/setup/course', label: 'Course', key: 'generate_curriculum' as const },
  { path: '/hatch/setup/invite', label: 'Invite', key: 'invite_new_hires' as const },
] as const;

export function HatchSetupProgressBar() {
  const pathname = usePathname() || '';
  const { checklist, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  const activeIndex = STEP_META.findIndex((s) => pathname.startsWith(s.path));
  const ix = activeIndex >= 0 ? activeIndex : 0;

  const doneForStep = (key: (typeof STEP_META)[number]['key']) =>
    checklist?.items?.find((c) => c.key === key)?.completed ?? false;

  const currentKey = STEP_META[ix]?.key;
  const pct =
    ((ix + (currentKey && doneForStep(currentKey) ? 1 : 0.35)) / STEP_META.length) * 100;

  return (
    <div className="mb-8 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STEP_META.map((step, i) => {
          const active = pathname.startsWith(step.path);
          const done = doneForStep(step.key) && !active;
          return (
            <motion.div
              key={step.path}
              initial={false}
              animate={{
                opacity: 1,
                y: active ? -2 : 0,
              }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              <Link
                href={step.path}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  active &&
                    'border-border bg-muted/50 text-foreground shadow-none ring-0',
                  done &&
                    !active &&
                    'border-success/35 bg-success/10 text-success dark:border-success/40 dark:bg-success/15',
                  !active && !done && 'border-border bg-muted/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
              >
                {done ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-success text-success-foreground">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                ) : (
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold',
                      active
                        ? 'bg-foreground/12 text-foreground'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {i + 1}
                  </span>
                )}
                {step.label}
              </Link>
            </motion.div>
          );
        })}
      </div>
      <div className="h-0.5 w-full rounded-full bg-muted overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-primary"
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, pct)}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </div>
    </div>
  );
}
