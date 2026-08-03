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
import { wordsOverLimit } from '@/features/onboarding/onbWordLimit';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { OnboardingQuestionCounter } from '@/features/onboarding/onboardingWizardChrome';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { onbWizardNextBtn, onbWizardPrevBtn, onbWizardQuestionTitle } from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingMultiSelectOptions } from '@/components/ui/onboarding-multi-select-options';
import {
  handleReviewEditGoPrev,
  reviewEditBackLabel,
  reviewEditForwardLabel,
} from '@/features/onboarding/teamOnboardingReviewEditNav';
import { formatCultureFoundation } from '@/features/onboarding/teamOnboardingCondensedFields';

export const COMMUNICATION_STYLE_OPTIONS = [
  { id: 'formal', label: 'Formal' },
  { id: 'conversational', label: 'Conversational' },
  { id: 'data_driven', label: 'Data-driven' },
  { id: 'relationship_first', label: 'Relationship-first' },
  { id: 'other', label: 'Other' },
] as const;

const MAX_VOICE_STYLE_SELECTIONS = 3;
const VOICE_STYLE_OTHER_ID = 'other';

const VOICE_STYLE_ID_SET = new Set<string>(COMMUNICATION_STYLE_OPTIONS.map((o) => o.id));

export type CommunicationStyleId = (typeof COMMUNICATION_STYLE_OPTIONS)[number]['id'] | '';

/** Human-readable summary for review + legacy `communication_style` string. */
export function formatVoiceReviewDisplay(ids: string[], custom: string): string {
  const uniq = [...new Set(ids.filter((id) => VOICE_STYLE_ID_SET.has(id)))];
  const preset = uniq.filter((id) => id !== VOICE_STYLE_OTHER_ID);
  const labels = preset.map((id) => COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === id)?.label ?? id);
  const c = custom.trim();
  const hasOther = uniq.includes(VOICE_STYLE_OTHER_ID);
  if (!labels.length && !hasOther && !c) return '·';
  const parts: string[] = [];
  if (labels.length) parts.push(labels.join(', '));
  if (hasOther && c) parts.push(`Other: ${c}`);
  else if (hasOther) parts.push('Other');
  else if (!labels.length && c) parts.push(c);
  return parts.join('\n\n');
}

export function buildVoiceStylePersistence(ids: string[], custom: string) {
  const uniq = [...new Set(ids.filter((id) => VOICE_STYLE_ID_SET.has(id)))];
  const c = custom.trim();
  const preset = uniq.filter((id) => id !== VOICE_STYLE_OTHER_ID);
  const labels = preset.map((id) => COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === id)?.label ?? id);
  const hasOther = uniq.includes(VOICE_STYLE_OTHER_ID);
  let communication_style = '';
  if (labels.length && hasOther && c) communication_style = `${labels.join(', ')}, ${c}`;
  else if (labels.length && hasOther) communication_style = labels.join(', ');
  else if (labels.length) communication_style = labels.join(', ');
  else if (hasOther && c) communication_style = c;
  else communication_style = c;
  return {
    communication_style: communication_style,
    communication_styles: uniq,
    ...(c ? { communication_style_custom: c } : {}),
  };
}

/** Restore multi-select + custom from server draft (supports legacy single-value `communication_style`). */
export function parseVoiceStylesFromDraft(cu: Record<string, unknown> | null): { ids: string[]; custom: string } {
  if (!cu) return { ids: [], custom: '' };
  const customKnown = typeof cu.communication_style_custom === 'string' ? cu.communication_style_custom : '';
  const rawArr = cu.communication_styles;
  if (Array.isArray(rawArr)) {
    const ids = rawArr.filter((x): x is string => typeof x === 'string' && VOICE_STYLE_ID_SET.has(x));
    if (ids.length > 0) return { ids, custom: customKnown };
  }
  const legacy = String(cu.communication_style ?? '').trim();
  if (!legacy) return { ids: [], custom: customKnown };
  const parts = legacy.split(/[,;|]/).map((t) => t.trim()).filter(Boolean);
  const ids: string[] = [];
  for (const tok of parts) {
    const slug = tok.toLowerCase().replace(/\s+/g, '_');
    const byId = COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === slug);
    if (byId) {
      ids.push(byId.id);
      continue;
    }
    const byLabel = COMMUNICATION_STYLE_OPTIONS.find((o) => o.label.toLowerCase() === tok.toLowerCase());
    if (byLabel) ids.push(byLabel.id);
  }
  const dedup = [...new Set(ids)];
  if (dedup.length > 0) return { ids: dedup, custom: customKnown };
  const single = COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === legacy);
  if (single) return { ids: [single.id], custom: customKnown };
  return { ids: [], custom: customKnown || legacy };
}

const WIZARD_STEPS = [
  {
    microLabel: 'Voice',
    title: 'How does your company communicate?',
    hint: 'Select 1 to 3 traits that match how you sound , or choose Other and describe. Shapes training scripts and the voice bot.',
  },
  {
    microLabel: 'Culture',
    title: 'Values and day-one pride',
    hint: 'Core values you hire and fire by, plus the story every new hire hears in week one , not the PR version.',
  },
  {
    microLabel: 'Guardrails',
    title: 'What is off-limits?',
    hint: 'One rule per line , discrete guardrails are easier to enforce in coaching. Especially important for regulated industries.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

/** Plain-language reason a question is not yet complete (shown when the user taps a blocked Next). */
function cultureBlockHint(idx: number): string {
  if (idx === 0) return 'Pick 1 to 3 communication styles (and describe it if you choose Other).';
  if (idx === 1) return 'Add your core values and day-one pride , a sentence or two each.';
  if (idx === 2) return 'List at least two off-limits rules, one per line.';
  return 'Complete this question to continue.';
}

function isStepValid(
  idx: number,
  p: {
    voiceStyleIds: string[];
    voiceStyleCustom: string;
    coreValues: string;
    dayOnePride: string;
    offLimits: string;
  },
): boolean {
  const over = (s: string) => wordsOverLimit(s) > 0;
  const presetIds = p.voiceStyleIds.filter((id) => id !== VOICE_STYLE_OTHER_ID);
  const hasOther = p.voiceStyleIds.includes(VOICE_STYLE_OTHER_ID);
  const selectionCount = presetIds.length + (hasOther ? 1 : 0);
  const voiceOk =
    selectionCount >= 1 &&
    selectionCount <= MAX_VOICE_STYLE_SELECTIONS &&
    (!hasOther || p.voiceStyleCustom.trim().length >= 8);
  switch (idx) {
    case 0:
      return voiceOk;
    case 1:
      return (
        answerHasRealContent(p.coreValues, 20) &&
        !over(p.coreValues) &&
        answerHasRealContent(p.dayOnePride, 20) &&
        !over(p.dayOnePride)
      );
    case 2: {
      const lines = p.offLimits
        .trim()
        .split(/\n/)
        .map((l) => l.trim().replace(/^[-•*]\s*/, ''))
        .filter((l) => l.length >= 3);
      return lines.length >= 2 && !over(p.offLimits);
    }
    default:
      return false;
  }
}

export interface TeamCultureStepProps {
  voiceStyleIds: string[];
  onVoiceStyleIdsChange: (ids: string[]) => void;
  voiceStyleCustom: string;
  onVoiceStyleCustomChange: (v: string) => void;
  coreValues: string;
  onCoreValuesChange: (v: string) => void;
  dayOnePride: string;
  onDayOnePrideChange: (v: string) => void;
  offLimits: string;
  onOffLimitsChange: (v: string) => void;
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
  returnToFinalReview?: boolean;
  suggestionContext?: OnboardingSuggestionContext | null;
}

export function TeamCultureStep({
  voiceStyleIds,
  onVoiceStyleIdsChange,
  voiceStyleCustom,
  onVoiceStyleCustomChange,
  coreValues,
  onCoreValuesChange,
  dayOnePride,
  onDayOnePrideChange,
  offLimits,
  onOffLimitsChange,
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
  returnToFinalReview,
  suggestionContext,
}: TeamCultureStepProps) {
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

  const payload = { voiceStyleIds, voiceStyleCustom, coreValues, dayOnePride, offLimits };

  useEffect(() => {
    setMaxReachedStep((m) => Math.max(m, wizardIndex));
  }, [wizardIndex]);

  const [attempted, setAttempted] = useState(false);
  useEffect(() => { setAttempted(false); }, [wizardIndex]);

  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid =
    !isReview && wizardIndex < QUESTION_COUNT ? isStepValid(wizardIndex, payload) : true;

  /** Why the Next/Continue action is blocked right now (null = good to go). */
  const blockedReason = busy
    ? null
    : returnToFinalReview
      ? currentValid
        ? null
        : cultureBlockHint(wizardIndex)
      : isReview
        ? canSubmit
          ? null
          : submitDisabledHint ?? 'Complete the earlier questions to continue.'
        : !currentValid
          ? cultureBlockHint(wizardIndex)
          : null;

  const goForward = () => {
    if (busy) return;
    if (blockedReason) {
      setAttempted(true);
      return;
    }
    if (returnToFinalReview || isReview) {
      void onContinue();
      return;
    }
    if (isLastQuestion) {
      setWizardIndex(REVIEW_INDEX);
      return;
    }
    setWizardIndex((i) => i + 1);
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
          Communication standards
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Ground every practice module in how you actually sound , and what you never say.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:mb-3.5" role="navigation" aria-label="Culture questions">
        {Array.from({ length: NAV_DOT_COUNT }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-current={wizardIndex === i ? 'step' : undefined}
            aria-label={i === REVIEW_INDEX ? 'Review answers' : `Question ${i + 1}`}
            disabled={i > maxReachedStep}
            onClick={() => {
              if (i <= maxReachedStep) setWizardIndex(i);
            }}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40',
              wizardIndex === i ? 'w-6 bg-[color:var(--onb-blue)]' : 'w-1.5 bg-[color:var(--t3)] opacity-40',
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

          <h2 className={onbWizardQuestionTitle}>{meta.title}</h2>
          <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
            {meta.hint}
          </p>

          <div className="mt-4">
            {wizardIndex === 0 ? (
              <OnboardingMultiSelectOptions
                options={[...COMMUNICATION_STYLE_OPTIONS]}
                value={voiceStyleIds}
                onChange={(next) => {
                  const dedup = [...new Set(next.filter((id) => VOICE_STYLE_ID_SET.has(id)))];
                  if (dedup.length > MAX_VOICE_STYLE_SELECTIONS) return;
                  onVoiceStyleIdsChange(dedup);
                  if (!dedup.includes(VOICE_STYLE_OTHER_ID)) onVoiceStyleCustomChange('');
                }}
                disabled={busy}
                selectionHint="Select 1 to 3 , you can pick multiple traits (not just one)."
                maxSelections={MAX_VOICE_STYLE_SELECTIONS}
                showCustomWhenId={VOICE_STYLE_OTHER_ID}
                customLabel="Other , describe"
                customPlaceholder="How you actually sound , channels, tone, words you use or avoid…"
                customValue={voiceStyleCustom}
                onCustomChange={onVoiceStyleCustomChange}
                customHint="Required when Other is selected (8+ characters)."
              />
            ) : null}
            {wizardIndex === 1 ? (
              <div className="space-y-4">
                <div className="relative">
                  <label htmlFor="b5-values" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Core values (3 to 5)
                  </label>
                  {suggestionContext ? (
                    <OnboardingSuggestionField
                      stepKey="communication"
                      questionKey="core_values"
                      context={suggestionContext}
                      value={coreValues}
                      onChange={onCoreValuesChange}
                      rows={5}
                      placeholder={'• Ownership\n• Straight talk\n• Customer-first\n(one per line , real values, not PR)'}
                      disabled={busy}
                      expandTitle="Core values"
                      attachControl={<TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />}
                    />
                  ) : (
                    <>
                      <textarea
                        id="b5-values"
                        rows={5}
                        value={coreValues}
                        onChange={(e) => onCoreValuesChange(e.target.value)}
                        className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none', teamOnboardingTextareaAttachPad)}
                        placeholder={'• Ownership\n• Straight talk\n• Customer-first\n(one per line , real values, not PR)'}
                      />
                      <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                      <OnboardingWordCount text={coreValues} />
                    </>
                  )}
                </div>
                <div className="relative">
                  <label htmlFor="b5-day1" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Day-one pride
                  </label>
                  {suggestionContext ? (
                    <OnboardingSuggestionField
                      stepKey="communication"
                      questionKey="day_one_pride"
                      context={suggestionContext}
                      value={dayOnePride}
                      onChange={onDayOnePrideChange}
                      rows={4}
                      placeholder="e.g. We only win when customers see results in 90 days , not when we close fast…"
                      disabled={busy}
                      expandTitle="Day-one pride"
                    />
                  ) : (
                    <>
                      <textarea
                        id="b5-day1"
                        rows={4}
                        value={dayOnePride}
                        onChange={(e) => onDayOnePrideChange(e.target.value)}
                        className={cn(onbQuizInputCls(), 'min-h-[100px] resize-none', teamOnboardingTextareaAttachPad)}
                        placeholder="e.g. We only win when customers see results in 90 days , not when we close fast…"
                      />
                      <OnboardingWordCount text={dayOnePride} />
                    </>
                  )}
                </div>
              </div>
            ) : null}
            {wizardIndex === 2 ? (
              suggestionContext ? (
                <OnboardingSuggestionField
                  stepKey="communication"
                  questionKey="off_limits_topics"
                  context={suggestionContext}
                  value={offLimits}
                  onChange={onOffLimitsChange}
                  rows={6}
                  placeholder={
                    '• Never guarantee outcomes we cannot document\n• Do not name Competitor X without approval\n• No medical or legal claims on calls'
                  }
                  disabled={busy}
                  expandTitle="Off-limits topics"
                  attachControl={<TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />}
                />
              ) : (
                <div className="relative">
                  <textarea
                    rows={6}
                    value={offLimits}
                    onChange={(e) => onOffLimitsChange(e.target.value)}
                    className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                    placeholder={
                      '• Never guarantee outcomes we cannot document\n• Do not name Competitor X without approval\n• No medical or legal claims on calls'
                    }
                  />
                  <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                  <OnboardingWordCount text={offLimits} />
                </div>
              )
            ) : null}
          </div>
          </>
          ) : (
            <div className="pb-1 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                Ready to continue
              </p>
              <h2 className="mt-2 text-[1.35rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.45rem]">
                Review culture &amp; communication
              </h2>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
                Each card shows the question and your answer. Tap edit on a card to change it before you connect tools.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:gap-3.5">
                <TeamBlockReviewRow
                  sectionLabel={WIZARD_STEPS[0].microLabel}
                  questionTitle={WIZARD_STEPS[0].title}
                  valueDisplay={formatVoiceReviewDisplay(voiceStyleIds, voiceStyleCustom)}
                  onEdit={() => setWizardIndex(0)}
                  valueClassName="whitespace-pre-wrap break-words"
                />
                <TeamBlockReviewRow
                  sectionLabel={WIZARD_STEPS[1].microLabel}
                  questionTitle={WIZARD_STEPS[1].title}
                  valueDisplay={formatCultureFoundation(coreValues, dayOnePride)}
                  onEdit={() => setWizardIndex(1)}
                  valueClassName="whitespace-pre-wrap break-words"
                />
                <TeamBlockReviewRow
                  sectionLabel={WIZARD_STEPS[2].microLabel}
                  questionTitle={WIZARD_STEPS[2].title}
                  valueDisplay={offLimits}
                  onEdit={() => setWizardIndex(2)}
                  valueClassName="whitespace-pre-wrap break-words"
                />
              </div>
            </div>
          )}

          <TeamOnboardingDocChips docFiles={docFiles} onRemoveDoc={onRemoveDocFile} docUploadError={docUploadError} />
        </div>

        <div className="shrink-0 bg-[color:var(--s2)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-5 sm:pt-4 sm:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {attempted && blockedReason ? (
            <p className="mb-2 text-[11px] font-medium leading-snug text-[color:var(--r,#ef4444)]" role="alert">
              {blockedReason}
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
              disabled={busy}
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
