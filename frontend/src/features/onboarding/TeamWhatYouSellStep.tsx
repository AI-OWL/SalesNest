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
  onbSelectCls,
} from '@/app/onboarding/onboardingBlockTheme';

export const PRICING_MODEL_OPTIONS = [
  { value: 'subscription', label: 'Subscription' },
  { value: 'one_time', label: 'One-time purchase' },
  { value: 'usage_based', label: 'Usage-based' },
  { value: 'enterprise_custom', label: 'Custom / enterprise' },
] as const;

export type PricingModelValue = (typeof PRICING_MODEL_OPTIONS)[number]['value'];

const cardShell =
  'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]';
const cardHead = 'shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s1)]/60 px-5 py-4 sm:px-6';
const cardTitle = 'mt-1 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg';
const cardBody = 'flex flex-col gap-8 px-5 py-6 sm:px-6 sm:py-7';

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  children: ReactNode;
}) {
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

export interface TeamWhatYouSellStepProps {
  oneLinePitch: string;
  onOneLinePitchChange: (v: string) => void;
  coreProduct: string;
  onCoreProductChange: (v: string) => void;
  keyFeatures: string;
  onKeyFeaturesChange: (v: string) => void;
  pricingModel: PricingModelValue | '';
  onPricingModelChange: (v: PricingModelValue | '') => void;
  acvRange: string;
  onAcvRangeChange: (v: string) => void;
  salesCycle: string;
  onSalesCycleChange: (v: string) => void;
  competitors: string;
  onCompetitorsChange: (v: string) => void;
  onBack: () => void;
  onContinue: () => void;
  busy: boolean;
  canSubmit: boolean;
  submitDisabledHint?: string | null;
}

export function TeamWhatYouSellStep({
  oneLinePitch,
  onOneLinePitchChange,
  coreProduct,
  onCoreProductChange,
  keyFeatures,
  onKeyFeaturesChange,
  pricingModel,
  onPricingModelChange,
  acvRange,
  onAcvRangeChange,
  salesCycle,
  onSalesCycleChange,
  competitors,
  onCompetitorsChange,
  onBack,
  onContinue,
  busy,
  canSubmit,
  submitDisabledHint = null,
}: TeamWhatYouSellStepProps) {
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
        <p className={onbCapsLabel}>Block 2</p>
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[2rem]">
          What you sell
        </h1>
        <p className="text-[15px] leading-relaxed text-[color:var(--t2)] sm:text-base sm:leading-relaxed">
          The LLM cannot generate good objection handling or product training without this.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <section className={cardShell} aria-labelledby="b2-offer-title">
          <div className={cardHead}>
            <p className={onbCapsLabel}>Your offer</p>
            <h2 id="b2-offer-title" className={cardTitle}>
              Positioning &amp; proof
            </h2>
          </div>
          <div className={cardBody}>
            <Field
              id="b2-pitch"
              label="One-line pitch"
              hint="Plain English — refine what you started on the last step."
            >
              <textarea
                id="b2-pitch"
                aria-describedby="b2-pitch-hint"
                rows={4}
                value={oneLinePitch}
                onChange={(e) => onOneLinePitchChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[120px] resize-y')}
                placeholder="e.g. State-funded AI training for workforce teams."
              />
            </Field>
            <Field
              id="b2-core"
              label="Core product / service"
              hint="A few sentences: what it does and who gets value day-to-day."
            >
              <textarea
                id="b2-core"
                aria-describedby="b2-core-hint"
                rows={6}
                value={coreProduct}
                onChange={(e) => onCoreProductChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[160px] resize-y')}
                placeholder="Product, main workflows, primary user…"
              />
            </Field>
            <Field
              id="b2-features"
              label="Key features or differentiators"
              hint="3–5 bullets — one per line is perfect."
            >
              <textarea
                id="b2-features"
                aria-describedby="b2-features-hint"
                rows={5}
                value={keyFeatures}
                onChange={(e) => onKeyFeaturesChange(e.target.value)}
                className={cn(onbInputCls(false), 'min-h-[140px] resize-y')}
                placeholder={'• …\n• …\n• …'}
              />
            </Field>
          </div>
        </section>

        <section className={cardShell} aria-labelledby="b2-deals-title">
          <div className={cardHead}>
            <p className={onbCapsLabel}>Commercial</p>
            <h2 id="b2-deals-title" className={cardTitle}>
              Pricing &amp; competition
            </h2>
          </div>
          <div className={cardBody}>
            <div className="grid gap-8 sm:grid-cols-2 sm:gap-7">
              <Field id="b2-pricing" label="Pricing model" hint="Shapes negotiation and deal-structure coaching.">
                <select
                  id="b2-pricing"
                  aria-describedby="b2-pricing-hint"
                  value={pricingModel}
                  onChange={(e) => onPricingModelChange((e.target.value || '') as PricingModelValue | '')}
                  className={cn(onbSelectCls(), 'cursor-pointer')}
                >
                  <option value="">Choose…</option>
                  {PRICING_MODEL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                id="b2-acv"
                label="ACV / deal size"
                hint="Rough range — transactional vs enterprise."
              >
                <input
                  id="b2-acv"
                  aria-describedby="b2-acv-hint"
                  type="text"
                  value={acvRange}
                  onChange={(e) => onAcvRangeChange(e.target.value)}
                  className={onbInputCls(false)}
                  placeholder="e.g. $15k–$40k ARR"
                />
              </Field>
            </div>
            <div className="grid gap-8 sm:grid-cols-2 sm:gap-7">
              <Field id="b2-cycle" label="Sales cycle length" hint="Typical time-to-close for your motion.">
                <input
                  id="b2-cycle"
                  aria-describedby="b2-cycle-hint"
                  type="text"
                  value={salesCycle}
                  onChange={(e) => onSalesCycleChange(e.target.value)}
                  className={onbInputCls(false)}
                  placeholder="e.g. 2–4 weeks or 6–9 months"
                />
              </Field>
              <Field id="b2-comp" label="Top competitors" hint="Who you lose to most — fuels battlecard-style drills.">
                <textarea
                  id="b2-comp"
                  aria-describedby="b2-comp-hint"
                  rows={5}
                  value={competitors}
                  onChange={(e) => onCompetitorsChange(e.target.value)}
                  className={cn(onbInputCls(false), 'min-h-[140px] resize-y')}
                  placeholder={'1. …\n2. …\n3. …'}
                />
              </Field>
            </div>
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
