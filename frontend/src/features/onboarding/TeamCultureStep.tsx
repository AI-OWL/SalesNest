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
import { MAX_ONBOARDING_TEXT_WORDS, countWords, wordsOverLimit } from '@/features/onboarding/onbWordLimit';
import { OnboardingMultiSelectOptions } from '@/components/ui/onboarding-multi-select-options';

export const COMMUNICATION_STYLE_OPTIONS = [
  { id: 'formal', label: 'Formal' },
  { id: 'conversational', label: 'Conversational' },
  { id: 'data_driven', label: 'Data-driven' },
  { id: 'relationship_first', label: 'Relationship-first' },
] as const;

const VOICE_STYLE_ID_SET = new Set<string>(COMMUNICATION_STYLE_OPTIONS.map((o) => o.id));

export type CommunicationStyleId = (typeof COMMUNICATION_STYLE_OPTIONS)[number]['id'] | '';

/** Human-readable summary for review + legacy `communication_style` string. */
export function formatVoiceReviewDisplay(ids: string[], custom: string): string {
  const uniq = [...new Set(ids.filter((id) => VOICE_STYLE_ID_SET.has(id)))];
  const labels = uniq.map((id) => COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === id)?.label ?? id);
  const c = custom.trim();
  if (!labels.length && !c) return '—';
  if (labels.length && c) return `${labels.join(', ')}\n\nNotes: ${c}`;
  if (labels.length) return labels.join(', ');
  return c;
}

export function buildVoiceStylePersistence(ids: string[], custom: string) {
  const uniq = [...new Set(ids.filter((id) => VOICE_STYLE_ID_SET.has(id)))];
  const c = custom.trim();
  const labels = uniq.map((id) => COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === id)?.label ?? id);
  let communication_style = '';
  if (labels.length && c) communication_style = `${labels.join(', ')} — ${c}`;
  else if (labels.length) communication_style = labels.join(', ');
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
    hint: 'This shapes tone across training scripts and the voice bot.',
  },
  {
    microLabel: 'Values',
    title: 'Core company values (3–5)',
    hint: 'Not the PR version — the ones you hire and fire by.',
  },
  {
    microLabel: 'Day one',
    title: 'What are you proud to tell every new hire?',
    hint: 'What you want every employee to internalize from week one.',
  },
  {
    microLabel: 'Guardrails',
    title: 'What is off-limits?',
    hint: 'Topics, competitors, or claims to avoid — especially for regulated industries.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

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
  const voiceOk =
    p.voiceStyleIds.length > 0 || p.voiceStyleCustom.trim().length >= 8;
  switch (idx) {
    case 0:
      return voiceOk;
    case 1:
      return p.coreValues.trim().length >= 20 && !over(p.coreValues);
    case 2:
      return p.dayOnePride.trim().length >= 20 && !over(p.dayOnePride);
    case 3:
      return p.offLimits.trim().length >= 15 && !over(p.offLimits);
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

  const wordHint = (s: string) => {
    const w = countWords(s);
    const over = wordsOverLimit(s);
    if (over > 0) {
      return (
        <p className="mt-1 text-[11px] text-amber-500/95" role="status">
          {over} word{over === 1 ? '' : 's'} over {MAX_ONBOARDING_TEXT_WORDS} — shorten or attach a document.
        </p>
      );
    }
    return (
      <p className="mt-1 text-[11px] text-[color:var(--t3)]">
        {w} / {MAX_ONBOARDING_TEXT_WORDS} words
      </p>
    );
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
          Back
        </button>
        <h1 className="mt-1.5 min-h-[1.25rem] w-full text-[13px] font-semibold uppercase leading-normal tracking-[0.1em] text-black dark:text-[color:var(--t1)] sm:min-h-[1.35rem] sm:text-[14px]">
          Culture &amp; Communication
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Ground every practice module in how you actually sound — and what you never say.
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
              <OnboardingMultiSelectOptions
                options={[...COMMUNICATION_STYLE_OPTIONS]}
                value={voiceStyleIds}
                onChange={onVoiceStyleIdsChange}
                disabled={busy}
                customLabel="Your own words (optional)"
                customPlaceholder="Blend traits, channels, or tone rules — e.g. “Slack-first, no hype adjectives…”"
                customValue={voiceStyleCustom}
                onCustomChange={onVoiceStyleCustomChange}
                customHint="Pick any traits that apply. Add nuance here if your voice is a mix or does not fit the list."
              />
            ) : null}
            {wizardIndex === 1 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={coreValues}
                  onChange={(e) => onCoreValuesChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder={'One per line or short bullets — 3–5 real values.'}
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(coreValues)}
              </div>
            ) : null}
            {wizardIndex === 2 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={dayOnePride}
                  onChange={(e) => onDayOnePrideChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="What you want every employee to carry into customer conversations…"
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(dayOnePride)}
              </div>
            ) : null}
            {wizardIndex === 3 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={offLimits}
                  onChange={(e) => onOffLimitsChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="Claims, competitors, or phrases reps must never use on a live call."
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(offLimits)}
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
                  valueDisplay={coreValues}
                  onEdit={() => setWizardIndex(1)}
                  valueClassName="whitespace-pre-wrap break-words"
                />
                <TeamBlockReviewRow
                  sectionLabel={WIZARD_STEPS[2].microLabel}
                  questionTitle={WIZARD_STEPS[2].title}
                  valueDisplay={dayOnePride}
                  onEdit={() => setWizardIndex(2)}
                  valueClassName="whitespace-pre-wrap break-words"
                />
                <TeamBlockReviewRow
                  sectionLabel={WIZARD_STEPS[3].microLabel}
                  questionTitle={WIZARD_STEPS[3].title}
                  valueDisplay={offLimits}
                  onEdit={() => setWizardIndex(3)}
                  valueClassName="whitespace-pre-wrap break-words"
                />
              </div>
            </div>
          )}

          <TeamOnboardingDocChips docFiles={docFiles} onRemoveDoc={onRemoveDocFile} docUploadError={docUploadError} />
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
