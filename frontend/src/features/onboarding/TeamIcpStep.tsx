'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  onbAccentPrimaryCta,
  onbCapsLabel,
  onbFieldHelp,
  onbFieldLabel,
  onbInputCls,
} from '@/app/onboarding/onboardingBlockTheme';

const cardShell =
  'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]';
const cardHead = 'shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s1)]/60 px-5 py-4 sm:px-6';
const cardTitle = 'mt-1 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg';
const cardBody = 'flex flex-col gap-8 px-5 py-6 sm:px-6 sm:py-7';

function Field({ id, label, hint, children }: { id: string; label: string; hint: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div>
        <label htmlFor={id} className={onbFieldLabel}>
          {label}
        </label>
        <p id={`${id}-hint`} className={cn(onbFieldHelp, 'mt-1')}>
          {hint}
        </p>
      </div>
      <div className="pt-1">{children}</div>
    </div>
  );
}

export interface TeamIcpStepProps {
  icpSummary: string;
  onIcpSummaryChange: (v: string) => void;
  primaryBuyer: string;
  onPrimaryBuyerChange: (v: string) => void;
  secondaryPersonas: string;
  onSecondaryPersonasChange: (v: string) => void;
  painPoints: string;
  onPainPointsChange: (v: string) => void;
  objections: string;
  onObjectionsChange: (v: string) => void;
  triggerEvents: string;
  onTriggerEventsChange: (v: string) => void;
  onBack: () => void;
  onContinue: () => void;
  busy: boolean;
  canSubmit: boolean;
  submitDisabledHint?: string | null;
}

export function TeamIcpStep({
  icpSummary,
  onIcpSummaryChange,
  primaryBuyer,
  onPrimaryBuyerChange,
  secondaryPersonas,
  onSecondaryPersonasChange,
  painPoints,
  onPainPointsChange,
  objections,
  onObjectionsChange,
  triggerEvents,
  onTriggerEventsChange,
  onBack,
  onContinue,
  busy,
  canSubmit,
  submitDisabledHint = null,
}: TeamIcpStepProps) {
  return (
    <div className="w-full max-w-6xl scroll-mt-24 px-3 pb-12 sm:scroll-mt-28 sm:px-5">
      <div className="sticky top-0 z-20 -mx-3 mb-6 border-b border-[color:var(--line2)] bg-[color:var(--bg)]/92 px-3 py-3 backdrop-blur-md sm:-mx-5 sm:mb-7 sm:px-5">
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-[15px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)] disabled:opacity-40"
          onClick={onBack}
          disabled={busy}
        >
          <ArrowLeft className="h-4 w-4 shrink-0 text-[color:var(--t2)]" aria-hidden />
          Back
        </button>
      </div>

      <header className="mb-8 max-w-3xl space-y-3 sm:mb-10">
        <p className={onbCapsLabel}>Block 3</p>
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[2rem]">
          Who they sell to (ICP)
        </h1>
        <p className="text-[15px] leading-relaxed text-[color:var(--t2)] sm:text-base sm:leading-relaxed">
          Without this, the LLM defaults to generic buyers and weak roleplay. Keep it concrete.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <section className={cardShell} aria-labelledby="icp-buyers-title">
          <div className={cardHead}>
            <p className={onbCapsLabel}>Buyers</p>
            <h2 id="icp-buyers-title" className={cardTitle}>
              Accounts &amp; people
            </h2>
          </div>
          <div className={cardBody}>
            <Field
              id="b3-icp"
              label="Ideal Customer Profile (ICP)"
              hint="Industry, company size, geography — what a great-fit account looks like."
            >
              <textarea
                id="b3-icp"
                aria-describedby="b3-icp-hint"
                rows={5}
                value={icpSummary}
                onChange={(e) => onIcpSummaryChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[128px] resize-y')}
                placeholder="e.g. US B2B SaaS, 100–800 employees…"
              />
            </Field>
            <Field
              id="b3-primary"
              label="Primary buyer persona"
              hint="Role + seniority (e.g. VP Sales, 200-person SaaS)."
            >
              <textarea
                id="b3-primary"
                aria-describedby="b3-primary-hint"
                rows={4}
                value={primaryBuyer}
                onChange={(e) => onPrimaryBuyerChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[112px] resize-y')}
                placeholder="What they care about on the first call…"
              />
            </Field>
            <Field
              id="b3-secondary"
              label="Secondary personas"
              hint="Champion, economic buyer, legal / procurement — who else is in the room?"
            >
              <textarea
                id="b3-secondary"
                aria-describedby="b3-secondary-hint"
                rows={4}
                value={secondaryPersonas}
                onChange={(e) => onSecondaryPersonasChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[112px] resize-y')}
                placeholder="Short bullets or one per line."
              />
            </Field>
          </div>
        </section>

        <section className={cardShell} aria-labelledby="icp-motion-title">
          <div className={cardHead}>
            <p className={onbCapsLabel}>Motion</p>
            <h2 id="icp-motion-title" className={cardTitle}>
              Pain &amp; urgency
            </h2>
          </div>
          <div className={cardBody}>
            <Field
              id="b3-pain"
              label="Top customer pain points"
              hint="Problems before they buy — drives discovery and pitch drills."
            >
              <textarea
                id="b3-pain"
                aria-describedby="b3-pain-hint"
                rows={5}
                value={painPoints}
                onChange={(e) => onPainPointsChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[128px] resize-y')}
                placeholder={'1. …\n2. …\n3. …'}
              />
            </Field>
            <Field
              id="b3-obj"
              label="Common objections"
              hint="3–5 real lines (price, status quo, security). G2 is a good source if unsure."
            >
              <textarea
                id="b3-obj"
                aria-describedby="b3-obj-hint"
                rows={5}
                value={objections}
                onChange={(e) => onObjectionsChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[128px] resize-y')}
                placeholder={'1. …\n2. …\n3. …'}
              />
            </Field>
            <Field
              id="b3-trig"
              label="Trigger events"
              hint="What makes them buy now — funding, growth, leadership, compliance…"
            >
              <textarea
                id="b3-trig"
                aria-describedby="b3-trig-hint"
                rows={4}
                value={triggerEvents}
                onChange={(e) => onTriggerEventsChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[112px] resize-y')}
                placeholder="Bullets are fine."
              />
            </Field>
          </div>
        </section>
      </div>

      <footer className="mt-10 flex w-full flex-col items-stretch gap-3 border-t border-[color:var(--line)] pt-8 sm:mt-12 sm:max-w-[min(100%,380px)] sm:items-end sm:self-end">
        {!canSubmit && !busy && submitDisabledHint ? (
          <p className="text-[13px] leading-snug text-[color:var(--t2)] sm:text-right" role="status">
            {submitDisabledHint}
          </p>
        ) : null}
        <button
          type="button"
          className={cn(
            onbAccentPrimaryCta,
            'mx-auto w-full max-w-[240px] sm:mx-0 sm:ml-auto sm:w-auto sm:min-w-[200px] sm:max-w-[260px]',
          )}
          disabled={!canSubmit || busy}
          title={!canSubmit && !busy && submitDisabledHint ? submitDisabledHint : 'Continue'}
          onClick={onContinue}
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" aria-hidden />
              Saving…
            </>
          ) : (
            'Continue'
          )}
        </button>
      </footer>
    </div>
  );
}
