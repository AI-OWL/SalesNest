'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { onbWizardNextBtn, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';

/** In-card counter — distinct from top bar “Step X of Y: Section”. */
export function OnboardingQuestionCounter({
  questionIndex,
  questionTotal,
  sectionHint,
}: {
  questionIndex: number;
  questionTotal: number;
  sectionHint?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[11px] font-medium text-[color:var(--t2)]">
        Question{' '}
        <span className="font-semibold text-[color:var(--t1)]">{questionIndex + 1}</span>
        <span className="text-[color:var(--t3)]"> of {questionTotal}</span>
        {sectionHint ? (
          <span className="text-[color:var(--t3)]"> · {sectionHint}</span>
        ) : null}
      </span>
    </div>
  );
}

export function OnboardingWizardPrevButton({
  children,
  disabled,
  onClick,
  className,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cn(onbWizardPrevBtn, className)}>
      {children}
    </button>
  );
}

export function OnboardingWizardNextButton({
  children,
  disabled,
  onClick,
  title,
  className,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(onbWizardNextBtn, className)}
    >
      {children}
    </button>
  );
}
