'use client';

import { ArrowRight, CheckCircle2, FileText, LayoutTemplate, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';

type Props = {
  email?: string | null;
  onClose?: () => void;
  /** Resume gap-resolution re-upload uses shorter copy. */
  variant?: 'first-time' | 'resume';
  /** UI walkthrough (`?test=1`) — Continue advances to embedded review preview. */
  testPreview?: boolean;
};

const NEXT_STEPS = [
  {
    icon: FileText,
    title: 'Automated document analysis',
    body: 'Our system extracts product details, customer profiles, and sales process information from your uploads.',
  },
  {
    icon: LayoutTemplate,
    title: 'Workspace configuration',
    body: 'Your Company DNA, objection handling, and onboarding modules are built automatically from that data.',
  },
  {
    icon: Mail,
    title: 'Email notification',
    body: 'You receive a link to review your workspace as soon as automated processing finishes.',
  },
] as const;

export function TeamOnboardingProcessingStep({ email, onClose, variant = 'first-time', testPreview = false }: Props) {
  const displayEmail = email?.trim() || 'your work email';
  const isResume = variant === 'resume';

  return (
    <div className={cn('mx-auto w-full max-w-4xl flex flex-col gap-5')}>
      <OnboardingPageHeader
        title={isResume ? 'Updated documents received' : 'Documents received'}
        description={
          isResume
            ? "We've received your updated documents. Our system is automatically re-checking your workspace setup and will email you when there is a next step."
            : 'Your materials are being analyzed automatically. We will notify you when your workspace is ready.'
        }
      />

      <div
        className={cn(
          onbCardShell,
          'flex flex-col overflow-hidden rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.08)]',
        )}
      >
        <div className="px-7 py-7 sm:px-10 sm:py-8">
          <div className="flex gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--onb-blue)]">
              <CheckCircle2 className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div className="min-w-0 space-y-1.5 pt-0.5">
              <p className="text-[15px] font-medium tracking-[-0.01em] text-[color:var(--t1)]">
                Automated processing in progress
              </p>
              <p className="text-[13.5px] leading-relaxed text-[color:var(--t2)]">
                {isResume ? (
                  <>
                    Your updated files have been submitted securely. Our system is analyzing them now and will email you
                    {displayEmail !== 'your work email' ? (
                      <>
                        {' '}
                        at{' '}
                        <span className="font-medium text-[color:var(--t2)]">{displayEmail}</span>
                      </>
                    ) : null}{' '}
                    when we have finished re-checking your documents.
                  </>
                ) : (
                  <>
                    Your files have been submitted securely. Our system is building your workspace and will send an update
                    {displayEmail !== 'your work email' ? (
                      <>
                        {' '}
                        to{' '}
                        <span className="font-medium text-[color:var(--t2)]">{displayEmail}</span>
                      </>
                    ) : null}{' '}
                    when your workspace is ready to review.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="my-6 h-px bg-[color:var(--line)]" />

          <div className="space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              What happens next
            </p>
            <ul className="space-y-4">
              {NEXT_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex gap-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--onb-blue-soft)] text-[color:var(--onb-blue)]">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 pt-1">
                      <p className="text-[13.5px] font-medium tracking-[-0.01em] text-[color:var(--t1)]">
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                        {step.body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="mt-6 text-[12px] leading-relaxed text-[color:var(--t2)]">
            <span className="font-medium text-[color:var(--t2)]">No action required.</span> You may
            leave this page — processing continues automatically in the background.
          </p>
        </div>

        {onClose ? (
          <OnboardingCardFooter>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                {testPreview
                  ? 'Preview the review screen next — no email or processing required.'
                  : 'We will email you automatically when your workspace is ready'}
              </p>
              <Button
                type="button"
                size="lg"
                onClick={onClose}
                className={cn(onbStepPrimaryBtn, 'rounded-xl')}
              >
                {testPreview ? 'Continue to review' : 'Continue'}
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </OnboardingCardFooter>
        ) : null}
      </div>
    </div>
  );
}
