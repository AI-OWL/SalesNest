'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls, onbQuizSelectCls } from '@/app/onboarding/onboardingBlockTheme';
import {
  TeamOnboardingAttachInlineInput,
  TeamOnboardingAttachInlineTextarea,
  TeamOnboardingDocChips,
  TeamOnboardingHiddenDocInput,
  teamOnboardingInputAttachPad,
  teamOnboardingTextareaAttachPad,
} from '@/features/onboarding/teamOnboardingDocAttach';
import { TeamBlockReviewRow } from '@/features/onboarding/teamBlockReview';

export const PRICING_MODEL_OPTIONS = [
  { value: 'subscription', label: 'Subscription' },
  { value: 'one_time', label: 'One-time purchase' },
  { value: 'usage_based', label: 'Usage-based' },
  { value: 'enterprise_custom', label: 'Custom / enterprise' },
] as const;

export type PricingModelValue = (typeof PRICING_MODEL_OPTIONS)[number]['value'];

const WIZARD_STEPS = [
  {
    microLabel: 'One-line pitch',
    title: 'What is your one-line pitch?',
    hint: 'Plain English — refine what you started on the company step.',
  },
  {
    microLabel: 'Core offer',
    title: 'Describe your core product or service',
    hint: 'A few sentences: what it does and who gets value day-to-day.',
  },
  {
    microLabel: 'Differentiators',
    title: 'Key features or differentiators',
    hint: '3–5 bullets — one per line is perfect.',
  },
  {
    microLabel: 'Pricing model',
    title: 'How do you price?',
    hint: 'Shapes negotiation and deal-structure coaching.',
  },
  {
    microLabel: 'Deal size',
    title: 'Typical ACV / deal size',
    hint: 'Rough range — transactional vs enterprise.',
  },
  {
    microLabel: 'Sales cycle',
    title: 'Typical sales cycle length',
    hint: 'Time-to-close for your motion.',
  },
  {
    microLabel: 'Competition',
    title: 'Who are your top competitors?',
    hint: 'Names only — one per line or comma-separated (e.g. Acme, Beta). Used for Company DNA competitor coverage.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
/** Screen after last question — same pattern as company profile “Review”. */
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

function pricingModelLabel(pm: PricingModelValue | ''): string {
  if (!pm) return '—';
  return PRICING_MODEL_OPTIONS.find((o) => o.value === pm)?.label ?? pm;
}

function isStepValid(
  idx: number,
  p: {
    oneLinePitch: string;
    coreProduct: string;
    keyFeatures: string;
    pricingModel: PricingModelValue | '';
    acvRange: string;
    salesCycle: string;
    competitors: string;
  },
): boolean {
  switch (idx) {
    case 0:
      return p.oneLinePitch.trim().length >= 3;
    case 1:
      return p.coreProduct.trim().length >= 40;
    case 2:
      return p.keyFeatures.trim().length >= 20;
    case 3:
      return !!p.pricingModel;
    case 4:
      return p.acvRange.trim().length >= 2;
    case 5:
      return p.salesCycle.trim().length >= 2;
    case 6:
      return p.competitors.trim().length >= 10;
    default:
      return false;
  }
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
  docFiles: { id: string; file: File }[];
  docUploadError: string | null;
  onAddDocFiles: (files: FileList | null) => void;
  onRemoveDocFile: (id: string) => void;
  /** When set, wizard position is owned by parent (resume / persistence). */
  controlledWizardIndex?: number;
  onWizardIndexChange?: (index: number) => void;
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
  docFiles,
  docUploadError,
  onAddDocFiles,
  onRemoveDocFile,
  controlledWizardIndex,
  onWizardIndexChange,
}: TeamWhatYouSellStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const openDocPicker = () => fileInputRef.current?.click();

  const [internalWizard, setInternalWizard] = useState(0);
  const wizControlled = controlledWizardIndex !== undefined;
  const wizardIndex = wizControlled ? controlledWizardIndex : internalWizard;

  const setWizardIndex = (update: number | ((prev: number) => number)) => {
    const cur = wizardIndex;
    let next = typeof update === 'function' ? update(cur) : update;
    if (next < 0) next = 0;
    if (next > REVIEW_INDEX) next = REVIEW_INDEX;
    if (!wizControlled) setInternalWizard(next);
    onWizardIndexChange?.(next);
  };

  const [maxReachedStep, setMaxReachedStep] = useState(0);

  const payload = {
    oneLinePitch,
    coreProduct,
    keyFeatures,
    pricingModel,
    acvRange,
    salesCycle,
    competitors,
  };

  useEffect(() => {
    setMaxReachedStep((m) => Math.max(m, wizardIndex));
  }, [wizardIndex]);

  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid =
    !isReview && wizardIndex < QUESTION_COUNT ? isStepValid(wizardIndex, payload) : true;

  const forwardDisabled = isReview
    ? !canSubmit || busy
    : isLastQuestion
      ? !isStepValid(QUESTION_COUNT - 1, payload)
      : !currentValid;

  const goForward = () => {
    if (isReview) {
      void onContinue();
      return;
    }
    if (isLastQuestion) {
      if (!isStepValid(QUESTION_COUNT - 1, payload)) return;
      setWizardIndex(REVIEW_INDEX);
      return;
    }
    if (!currentValid) return;
    setWizardIndex((i) => i + 1);
  };

  const goPrevQuestion = () => {
    if (isReview) {
      setWizardIndex(QUESTION_COUNT - 1);
      return;
    }
    if (wizardIndex > 0) {
      setWizardIndex((i) => i - 1);
      return;
    }
    onBack();
  };

  const meta = !isReview ? WIZARD_STEPS[wizardIndex] : null;

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden px-4 sm:px-6">
      <TeamOnboardingHiddenDocInput inputRef={fileInputRef} onAddFiles={onAddDocFiles} />
      <div className="w-full shrink-0 pb-6 sm:pb-7">
        <button
          type="button"
          className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          onClick={goPrevQuestion}
          disabled={busy}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Back
        </button>
        {/* Match embedded “Company profile” step title (CompanyDnaCreateScreen) */}
        <h1 className="mt-1.5 min-h-[1.25rem] w-full text-[13px] font-semibold uppercase leading-normal tracking-[0.1em] text-black dark:text-[color:var(--t1)] sm:min-h-[1.35rem] sm:text-[14px]">
          What you sell
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Strong product context is required for realistic objection handling and product training.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:mb-3.5" role="navigation" aria-label="Offer questions">
        {Array.from({ length: NAV_DOT_COUNT }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-current={wizardIndex === i ? 'step' : undefined}
            aria-label={i === REVIEW_INDEX ? 'Review answers' : `Question ${i + 1}`}
            disabled={i > maxReachedStep}
            onClick={() => { if (i <= maxReachedStep) setWizardIndex(i); }}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40',
              wizardIndex === i
                ? 'w-6 bg-[color:var(--onb-blue)]'
                : 'w-1.5 bg-[color:var(--t3)] opacity-40',
              i <= maxReachedStep ? 'cursor-pointer' : 'cursor-not-allowed opacity-20',
            )}
          />
        ))}
      </div>

      <div className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {!isReview && meta ? (
          <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium text-[color:var(--t2)]">
              Question {wizardIndex + 1}
              <span className="text-[color:var(--t3)]"> of {QUESTION_COUNT}</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">
              {meta.microLabel}
            </span>
          </div>

          <h2 className="text-[1.25rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.35rem]">
            {meta.title}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
            {meta.hint}
          </p>

          <div className="mt-4 sm:mt-5">
            {wizardIndex === 0 ? (
              <div className="relative">
                <textarea
                  id="b2-pitch"
                  rows={5}
                  value={oneLinePitch}
                  onChange={(e) => onOneLinePitchChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="e.g. State-funded Hatch training for workforce teams."
                  aria-invalid={oneLinePitch.trim().length > 0 && oneLinePitch.trim().length < 3}
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
              </div>
            ) : null}

            {wizardIndex === 1 ? (
              <div className="relative">
                <textarea
                  id="b2-core"
                  rows={6}
                  value={coreProduct}
                  onChange={(e) => onCoreProductChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="Product, main workflows, primary user…"
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
              </div>
            ) : null}

            {wizardIndex === 2 ? (
              <div className="relative">
                <textarea
                  id="b2-features"
                  rows={6}
                  value={keyFeatures}
                  onChange={(e) => onKeyFeaturesChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[130px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder={'• …\n• …\n• …'}
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
              </div>
            ) : null}

            {wizardIndex === 3 ? (
              <div className="relative">
                <select
                  id="b2-pricing"
                  value={pricingModel}
                  onChange={(e) => onPricingModelChange((e.target.value || '') as PricingModelValue | '')}
                  className={cn(onbQuizSelectCls(), 'pr-[4.5rem]')}
                >
                  <option value="">Choose…</option>
                  {PRICING_MODEL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <TeamOnboardingAttachInlineInput onClick={openDocPicker} className="right-10" />
                <ChevronDown
                  className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--t3)]"
                  aria-hidden
                />
              </div>
            ) : null}

            {wizardIndex === 4 ? (
              <div className="relative">
                <input
                  id="b2-acv"
                  type="text"
                  value={acvRange}
                  onChange={(e) => onAcvRangeChange(e.target.value)}
                  className={cn(onbQuizInputCls(), teamOnboardingInputAttachPad)}
                  placeholder="e.g. $15k–$40k ARR"
                />
                <TeamOnboardingAttachInlineInput onClick={openDocPicker} />
              </div>
            ) : null}

            {wizardIndex === 5 ? (
              <div className="relative">
                <input
                  id="b2-cycle"
                  type="text"
                  value={salesCycle}
                  onChange={(e) => onSalesCycleChange(e.target.value)}
                  className={cn(onbQuizInputCls(), teamOnboardingInputAttachPad)}
                  placeholder="e.g. 2–4 weeks or 6–9 months"
                />
                <TeamOnboardingAttachInlineInput onClick={openDocPicker} />
              </div>
            ) : null}

            {wizardIndex === 6 ? (
              <div className="relative">
                <textarea
                  id="b2-comp"
                  rows={6}
                  value={competitors}
                  onChange={(e) => onCompetitorsChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[130px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder={'One per line, or comma-separated (e.g. Acme, Beta, In-house build).'}
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
              </div>
            ) : null}
          </div>
          </>
          ) : (
            <div className="pb-1 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                Ready to continue
              </p>
              <h2 className="mt-2 text-[1.35rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.45rem]">
                Review what you sell
              </h2>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
                Each card shows the question and your answer. Tap edit on a card to change it, or continue when
                everything looks right.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:gap-3.5">
                {WIZARD_STEPS.map((step, i) => (
                  <TeamBlockReviewRow
                    key={step.microLabel}
                    sectionLabel={step.microLabel}
                    questionTitle={step.title}
                    valueDisplay={
                      i === 0 ? oneLinePitch
                        : i === 1 ? coreProduct
                          : i === 2 ? keyFeatures
                            : i === 3 ? pricingModelLabel(pricingModel)
                              : i === 4 ? acvRange
                                : i === 5 ? salesCycle
                                  : competitors
                    }
                    onEdit={() => setWizardIndex(i)}
                    valueClassName={
                      i === 0 || i === 1 || i === 2 || i === 6 ? 'whitespace-pre-wrap break-words' : undefined
                    }
                  />
                ))}
              </div>
            </div>
          )}

          <TeamOnboardingDocChips
            docFiles={docFiles}
            onRemoveDoc={onRemoveDocFile}
            docUploadError={docUploadError}
          />
        </div>

        <div className="shrink-0 bg-[color:var(--s2)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-5 sm:pt-4 sm:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {!canSubmit && !busy && isReview && submitDisabledHint ? (
            <p className="mb-2 text-[11px] leading-snug text-[color:var(--t3)]" role="status">
              {submitDisabledHint}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={goPrevQuestion}
              disabled={(wizardIndex === 0 && !isReview) || busy}
              className="inline-flex h-11 min-w-[92px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-[14px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-[background-color,opacity] hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s4)_50%)] disabled:pointer-events-none disabled:opacity-35"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={forwardDisabled}
              title={isReview && !canSubmit && !busy && submitDisabledHint ? submitDisabledHint : undefined}
              className="inline-flex h-11 min-w-[100px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--onb-blue)] px-5 text-[14px] font-semibold text-white shadow-none transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-40"
            >
              {busy && isReview ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                <>
                  {isReview ? 'Continue' : isLastQuestion ? 'Review' : 'Next'}
                  {!busy ? <ArrowRight className="h-4 w-4 shrink-0" aria-hidden /> : null}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
