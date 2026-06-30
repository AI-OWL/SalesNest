'use client';

import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingConfirmRow,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';

type Props = {
  email?: string | null;
  accepted: boolean;
  onAcceptedChange: (value: boolean) => void;
  onBack: () => void;
  onContinue: () => void;
};

const LEGAL_POINTS = [
  {
    icon: ShieldCheck,
    title: 'Your data stays yours',
    body: 'Uploads are used only to configure your workspace and power coaching for your team.',
  },
  {
    icon: Lock,
    title: 'Not used for model training',
    body: 'We do not use your company materials to train general-purpose AI models.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure processing',
    body: 'Files are handled through our document pipeline under our security and privacy policies.',
  },
];

export function TeamOnboardingLegalStep({
  email,
  accepted,
  onAcceptedChange,
  onBack,
  onContinue,
}: Props) {
  const displayEmail = email?.trim() || 'your work email';

  return (
    <div className={cn('mx-auto flex h-full min-h-0 w-full flex-col gap-4', ONBOARDING_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title="Review & confirm"
        description="A quick privacy check before we process your documents."
      />

      <div className={cn(onbCardShell, 'flex min-h-0 flex-1 flex-col overflow-hidden')}>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden px-6 py-5 sm:px-9 sm:py-6">
          <div className="shrink-0 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-4 sm:px-5">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--onb-blue)]">
                <Mail className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="text-[14px] font-medium text-[color:var(--t1)]">What happens next</p>
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  We&apos;ll process the information you shared to build your Company DNA and workspace.
                  You&apos;ll receive an email at{' '}
                  <span className="font-medium text-[color:var(--t1)]">{displayEmail}</span> with a
                  verification link and an update when processing is complete.
                </p>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-hidden">
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
              How we handle your data
            </p>
            <ul className="space-y-3">
              {LEGAL_POINTS.map((point) => {
                const Icon = point.icon;
                return (
                  <li key={point.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 text-[color:var(--t2)]">
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[color:var(--t1)]">{point.title}</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                        {point.body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="shrink-0 text-[12px] leading-relaxed text-[color:var(--t3)]">
            <span className="font-medium text-[color:var(--t2)]">Training notice.</span> SalesNest uses AI
            for simulated practice. Feedback may be incomplete. Not professional advice.
          </p>

          <OnboardingConfirmRow
            id="onb-legal-accept"
            checked={accepted}
            onCheckedChange={onAcceptedChange}
            title="I understand and agree"
            description="I consent to SalesNest processing my documents to build my workspace."
          />
        </div>

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={onBack} className={onbWizardPrevBtn}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back
            </button>
            <Button
              type="button"
              size="lg"
              disabled={!accepted}
              className="h-11 w-full border-0 bg-[color:var(--onb-blue)] text-[15px] font-semibold text-white shadow-none hover:brightness-110 disabled:opacity-40 sm:w-auto sm:min-w-[10rem]"
              onClick={onContinue}
            >
              Start processing
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );
}
