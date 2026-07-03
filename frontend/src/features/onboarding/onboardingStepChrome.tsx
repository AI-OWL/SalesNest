'use client';

import type { ReactNode } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import {
  onbFieldHelp,
  onbFieldLabel,
  onbWizardQuestionTitle,
} from '@/app/onboarding/onboardingBlockTheme';

export const ONBOARDING_FLOW_STEP_LABELS = [
  'Upload documents',
  'Privacy & data use',
  'Complete',
] as const;

export const ONBOARDING_CONTENT_MAX_W = 'max-w-6xl';

export function OnboardingPageHeader({
  title,
  description,
  align = 'left',
}: {
  title: string;
  description?: string;
  align?: 'left' | 'center';
}) {
  return (
    <header className={cn('shrink-0 space-y-1.5', align === 'center' && 'text-center')}>
      <h1
        className={cn(
          'text-balance text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-2xl',
          align === 'center' && 'text-center',
        )}
      >
        {title}
      </h1>
      {description ? (
        <p
          className={cn(
            'text-pretty text-sm leading-relaxed text-[color:var(--t2)]',
            align === 'center' && 'mx-auto max-w-md',
          )}
        >
          {description}
        </p>
      ) : null}
    </header>
  );
}

export function OnboardingSectionLabel({ children }: { children: ReactNode }) {
  return <p className={onbFieldLabel}>{children}</p>;
}

export function OnboardingSectionHelp({ children }: { children: ReactNode }) {
  return <p className={cn(onbFieldHelp, 'mt-1')}>{children}</p>;
}

export function OnboardingCardFooter({ children }: { children: ReactNode }) {
  return (
    <div className="shrink-0 border-t border-[color:var(--line)] px-6 py-4 sm:px-9 sm:py-4">
      {children}
    </div>
  );
}

export function OnboardingConfirmRow({
  id,
  checked,
  disabled,
  onCheckedChange,
  title,
  description,
  plain,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (value: boolean) => void;
  title: string;
  description: string;
  plain?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex items-start gap-3',
        plain
          ? 'py-0.5'
          : 'rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-4 py-3.5',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      )}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5"
      />
      <span className="min-w-0 space-y-0.5">
        <span className="block text-[14px] font-medium text-[color:var(--t1)]">{title}</span>
        <span className="block text-[13px] leading-relaxed text-[color:var(--t2)]">{description}</span>
      </span>
    </label>
  );
}

/** In-card step title (block 2+ style). */
export function OnboardingBlockTitle({ children }: { children: ReactNode }) {
  return <h2 className={onbWizardQuestionTitle}>{children}</h2>;
}
