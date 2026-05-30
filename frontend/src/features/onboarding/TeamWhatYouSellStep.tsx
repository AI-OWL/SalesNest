'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import {
  TeamOnboardingAttachInlineTextarea,
  TeamOnboardingDocChips,
  TeamOnboardingHiddenDocInput,
  teamOnboardingTextareaAttachPad,
} from '@/features/onboarding/teamOnboardingDocAttach';
import { TeamBlockReviewRow } from '@/features/onboarding/teamBlockReview';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import {
  handleReviewEditGoForward,
  handleReviewEditGoPrev,
  reviewEditBackLabel,
  reviewEditForwardLabel,
} from '@/features/onboarding/teamOnboardingReviewEditNav';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { OnboardingQuestionCounter } from '@/features/onboarding/onboardingWizardChrome';
import { onbWizardNextBtn, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';

const PRODUCT_QUESTION_KEYS = [
  'core_product_service',
  'key_features_or_differentiators',
  'top_competitors',
  'deal_economics',
] as const;

export const PRICING_MODEL_OPTIONS = [
  { value: 'subscription', label: 'Subscription' },
  { value: 'one_time', label: 'One-time purchase' },
  { value: 'usage_based', label: 'Usage-based' },
  { value: 'enterprise_custom', label: 'Custom / enterprise' },
  { value: 'other', label: 'Other — describe' },
] as const;

export type PricingModelValue = (typeof PRICING_MODEL_OPTIONS)[number]['value'];

const WIZARD_STEPS = [
  {
    microLabel: 'Core offer',
    title: 'Describe your core product or service',
    hint: 'Lead with a one-line pitch, then a few sentences on what you deliver and who benefits — we may suggest a draft from your website.',
    optional: false,
  },
  {
    microLabel: 'Differentiators',
    title: 'Key features or differentiators',
    hint: '3–5 bullets — one per line is perfect.',
    optional: false,
  },
  {
    microLabel: 'Competition',
    title: 'Who are your top competitors?',
    hint: 'Include named rivals and alternatives like in-house build or status quo.',
    optional: false,
  },
  {
    microLabel: 'Deal economics',
    title: 'Deal economics (optional)',
    hint: 'Pricing model, typical deal size, and sales cycle in one place — skip if unsure; you can enrich later.',
    optional: true,
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

/** Split stored range "10k – 50k" or legacy single value. */
export function parseAcvRange(stored: string): { low: string; high: string } {
  const t = stored.trim();
  if (!t) return { low: '', high: '' };
  const parts = t.split(/\s*[–—-]\s*/);
  if (parts.length >= 2) {
    return { low: parts[0].trim(), high: parts.slice(1).join('-').trim() };
  }
  return { low: t, high: '' };
}

export function formatAcvRange(low: string, high: string): string {
  const l = low.trim();
  const h = high.trim();
  if (l && h) return `${l} – ${h}`;
  return l || h;
}

export function pricingModelLabel(pm: PricingModelValue | '', custom: string): string {
  if (!pm) return '—';
  if (pm === 'other') {
    const c = custom.trim();
    return c ? `Other: ${c}` : 'Other';
  }
  return PRICING_MODEL_OPTIONS.find((o) => o.value === pm)?.label ?? pm;
}

function isStepValid(
  idx: number,
  p: {
    coreProduct: string;
    keyFeatures: string;
    competitors: string;
    dealEconomics: string;
  },
): boolean {
  switch (idx) {
    case 0:
      return answerHasRealContent(p.coreProduct, 40);
    case 1:
      return answerHasRealContent(p.keyFeatures, 20);
    case 2:
      return answerHasRealContent(p.competitors, 10);
    case 3:
      return !p.dealEconomics.trim() || p.dealEconomics.trim().length >= 4;
    default:
      return false;
  }
}

const SUGGESTION_QUESTION_INDICES = new Set([0, 1, 2]);

export interface TeamWhatYouSellStepProps {
  coreProduct: string;
  onCoreProductChange: (v: string) => void;
  keyFeatures: string;
  onKeyFeaturesChange: (v: string) => void;
  dealEconomics: string;
  onDealEconomicsChange: (v: string) => void;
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
  controlledWizardIndex?: number;
  onWizardIndexChange?: (index: number) => void;
  suggestionContext?: OnboardingSuggestionContext;
  returnToFinalReview?: boolean;
}

export function TeamWhatYouSellStep({
  coreProduct,
  onCoreProductChange,
  keyFeatures,
  onKeyFeaturesChange,
  dealEconomics,
  onDealEconomicsChange,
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
  suggestionContext,
  returnToFinalReview,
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
    coreProduct,
    keyFeatures,
    competitors,
    dealEconomics,
  };

  useEffect(() => {
    setMaxReachedStep((m) => Math.max(m, wizardIndex));
  }, [wizardIndex]);

  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid =
    !isReview && wizardIndex < QUESTION_COUNT ? isStepValid(wizardIndex, payload) : true;

  const forwardDisabled = returnToFinalReview
    ? !currentValid || busy
    : isReview
      ? !canSubmit || busy
      : isLastQuestion
        ? !isStepValid(QUESTION_COUNT - 1, payload)
        : !currentValid;

  const goForward = () => {
    handleReviewEditGoForward(
      returnToFinalReview,
      isReview ? canSubmit && !busy : currentValid,
      onContinue,
      () => {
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
      },
    );
  };

  const goPrevQuestion = () => {
    handleReviewEditGoPrev(returnToFinalReview, onBack, () => {
      if (isReview) {
        setWizardIndex(QUESTION_COUNT - 1);
        return;
      }
      if (wizardIndex > 0) {
        setWizardIndex((i) => i - 1);
        return;
      }
      onBack();
    });
  };

  const meta = !isReview ? WIZARD_STEPS[wizardIndex] : null;

  const renderField = () => {
    if (suggestionContext && SUGGESTION_QUESTION_INDICES.has(wizardIndex)) {
      const value =
        wizardIndex === 0 ? coreProduct : wizardIndex === 1 ? keyFeatures : competitors;
      const onChange =
        wizardIndex === 0 ? onCoreProductChange : wizardIndex === 1 ? onKeyFeaturesChange : onCompetitorsChange;
      return (
        <OnboardingSuggestionField
          stepKey="products"
          questionKey={PRODUCT_QUESTION_KEYS[wizardIndex]}
          context={suggestionContext}
          value={value}
          onChange={onChange}
          rows={wizardIndex === 0 ? 6 : 6}
        />
      );
    }

    switch (wizardIndex) {
      case 0:
        return (
          <div className="relative">
            <textarea
              id="b2-core"
              rows={6}
              value={coreProduct}
              onChange={(e) => onCoreProductChange(e.target.value)}
              className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
              placeholder="One-line pitch, then what you deliver and who benefits day-to-day."
            />
            <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
          </div>
        );
      case 1:
        return (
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
        );
      case 2:
        return (
          <div className="relative">
            <textarea
              id="b2-comp"
              rows={6}
              value={competitors}
              onChange={(e) => onCompetitorsChange(e.target.value)}
              className={cn(onbQuizInputCls(), 'min-h-[130px] resize-none', teamOnboardingTextareaAttachPad)}
              placeholder={'One per line, or comma-separated (e.g. Acme Co, Beta Inc, In-house build, Do nothing).'}
            />
            <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
          </div>
        );
      case 3:
        return (
          <textarea
            id="b2-deal-econ"
            rows={5}
            value={dealEconomics}
            onChange={(e) => onDealEconomicsChange(e.target.value)}
            className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none')}
            placeholder={'Pricing: subscription\nTypical deal size: $10k – $50k\nSales cycle: 2–4 months'}
          />
        );
      default:
        return null;
    }
  };

  const reviewValue = (i: number): string => {
    switch (i) {
      case 0:
        return coreProduct;
      case 1:
        return keyFeatures;
      case 2:
        return competitors;
      default:
        return dealEconomics.trim() || '— (skipped)';
    }
  };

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
          {reviewEditBackLabel(returnToFinalReview)}
        </button>
        <h1 className="mt-1.5 min-h-[1.25rem] w-full text-[13px] font-semibold uppercase leading-normal tracking-[0.1em] text-black dark:text-[color:var(--t1)] sm:min-h-[1.35rem] sm:text-[14px]">
          Products &amp; services
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Strong product context powers objection handling and product training — pick a suggestion or write your own.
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
                <OnboardingQuestionCounter
                  questionIndex={wizardIndex}
                  questionTotal={QUESTION_COUNT}
                  sectionHint="this section"
                />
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
                {renderField()}
                {[0, 1, 2, 3].includes(wizardIndex) ? (
                  <OnboardingWordCount
                    text={
                      wizardIndex === 0
                        ? coreProduct
                        : wizardIndex === 1
                          ? keyFeatures
                          : wizardIndex === 2
                            ? competitors
                            : dealEconomics
                    }
                  />
                ) : null}
              </div>
            </>
          ) : (
            <div className="pb-1 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                Ready to continue
              </p>
              <h2 className="mt-2 text-[1.35rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.45rem]">
                Review products &amp; services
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
                    valueDisplay={reviewValue(i)}
                    onEdit={() => setWizardIndex(i)}
                    valueClassName="whitespace-pre-wrap break-words"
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
              className={onbWizardPrevBtn}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={forwardDisabled}
              title={isReview && !canSubmit && !busy && submitDisabledHint ? submitDisabledHint : undefined}
              className={onbWizardNextBtn}
            >
              {busy && isReview ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                <>
                  {reviewEditForwardLabel(returnToFinalReview, isReview, isLastQuestion)}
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
