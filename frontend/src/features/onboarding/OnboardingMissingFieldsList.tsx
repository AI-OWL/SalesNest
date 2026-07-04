'use client';

import { Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';

type Props = {
  fields: OnboardingDnaGapField[];
  compact?: boolean;
  className?: string;
};

/** Pinpointed checklist: exact DNA fields still needed to reach 80%. */
export function OnboardingMissingFieldsList({ fields, compact = false, className }: Props) {
  if (!fields.length) return null;

  return (
    <ul className={cn('space-y-2', className)}>
      {fields.map((field) => (
        <li
          key={`${field.sectionId}-${field.fieldLabel}`}
          className={cn(
            'flex gap-2.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/30',
            compact ? 'px-3 py-2.5' : 'px-4 py-3',
          )}
        >
          <Circle className="mt-1 h-3.5 w-3.5 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
          <div className="min-w-0">
            <p className={cn('font-medium text-[color:var(--t1)]', compact ? 'text-[13px]' : 'text-[14px]')}>
              {field.fieldLabel}
            </p>
            <p className={cn('mt-0.5 leading-relaxed text-[color:var(--t2)]', compact ? 'text-[12px]' : 'text-[13px]')}>
              {field.prompt}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
