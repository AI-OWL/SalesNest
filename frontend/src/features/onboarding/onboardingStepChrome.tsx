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
  compact = false,
}: {
  title: string;
  description?: string;
  align?: 'left' | 'center';
  compact?: boolean;
}) {
  return (
    <header className={cn('shrink-0', compact ? 'space-y-1' : 'space-y-2', align === 'center' && 'text-center')}>
      <h1
        className={cn(
          'text-balance font-semibold tracking-tight text-[color:var(--t1)]',
          compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl',
          align === 'center' && 'text-center',
        )}
      >
        {title}
      </h1>
      {description ? (
        <p
          className={cn(
            'text-pretty leading-relaxed text-[color:var(--t2)]',
            compact ? 'text-[13px] sm:text-sm' : 'text-sm',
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

export function OnboardingCardFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'shrink-0 border-t border-[color:var(--line)] bg-[color:var(--s1)]/30 px-5 py-5 sm:px-8 sm:py-5',
        className,
      )}
    >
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
