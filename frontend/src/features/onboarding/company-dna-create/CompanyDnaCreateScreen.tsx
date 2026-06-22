'use client';

import { useState, useCallback, useMemo, useEffect, useRef, type MutableRefObject } from 'react';
import { useForm, useController } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  Eye,
  FileText,
  FilePlus,
  Loader2,
  Paperclip,
  Upload,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ProfileStepWideOptions } from '@/components/ui/profile-step-wide-options';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { cn } from '@/lib/utils';
import { TEAM_SIZE_PRESETS, TEAM_SIZE_PRESET_CUSTOM_ID } from '@/lib/onboardingTeamSize';
import { DnaAnalysisOrb } from './DnaAnalysisOrb';
import { DnaCreateKnowledgeModal } from './DnaCreateKnowledgeModal';
import { DnaThreeDotStepper } from './DnaThreeDotStepper';
import { analyzeCompany, extractDocument, type AnalyzeCompanyResult } from '@/features/hatch-admin/api/companyAnalyzer';
import { analyzeOnboardingSources as runOnboardingSourceAnalysis, analyzeSuccessMessage } from '@/features/onboarding/analyzeOnboardingSources';
import { CompanySourcesPanel } from '@/features/onboarding/company-dna-create/CompanySourcesPanel';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import { OnboardingExpandableTextField } from '@/features/onboarding/OnboardingExpandableTextField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import {
  getCachedOnboardingSuggestions,
  subscribeOnboardingSuggestionCache,
} from '@/features/onboarding/onboardingSuggestionCache';
import { heuristicOnboardingSuggestions } from '@/features/onboarding/heuristicOnboardingSuggestions';
import { pickBestSuggestion } from '@/features/onboarding/onboardingSuggestionUtils';
import { inferCanonicalIndustryIdFromPayload } from '@/features/onboarding/localCoachHints';
import {
  buildProfileEnrichmentPatch,
  enrichmentRequestKey,
  HOW_YOU_SELL_OPTIONS,
  isValidEnrichmentUrl,
} from '@/features/onboarding/companyDnaEnrichment';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { TeamBlockReviewRow } from '@/features/onboarding/teamBlockReview';
import {
  onbChoiceChip,
  onbChoiceChipActive,
  onbChoiceChipInactive,
  onbFieldHelp,
  onbOptionalSectionLabel,
  onbWizardNextBtn,
  onbWizardQuestionTitle,
} from '@/app/onboarding/onboardingBlockTheme';
import { isPlaceholderAnswer } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';

export type IndustryOption = { id: string; label: string };

export interface CompanyDnaCreateScreenProps {
  organizationName: string;
  onOrganizationNameChange: (v: string) => void;
  industryOptions: IndustryOption[];
  verticalId: string;
  onVerticalChange: (id: string) => void;
  customVertical: string;
  onCustomVerticalChange: (v: string) => void;
  showAddIndustry: boolean;
  onShowAddIndustry: () => void;
  teamSizeSeg: string;
  onTeamSizeSeg: (id: string) => void;
  teamSizeCustom: string;
  onTeamSizeCustom: (v: string) => void;
  whatSelling: string;
  onWhatSellingChange: (v: string) => void;
  primaryUrl: string;
  onPrimaryUrlChange: (v: string) => void;
  linkedUrls: string[];
  urlDraft: string;
  onUrlDraftChange: (v: string) => void;
  onAddLinkedUrl: () => void;
  onRemoveLinkedUrl: (u: string) => void;
  docFiles: { id: string; file: File }[];
  docUploadError: string | null;
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  onAddDocFiles: (files: FileList | null) => void;
  onRemoveDocFile: (id: string) => void;
  extraNotes: string;
  onExtraNotesChange: (v: string) => void;
  busy: boolean;
  canSubmit: boolean;
  onSubmit: () => void | Promise<void>;
  /** Full page (company-dna route) vs embedded in team shell (no duplicate nav/stepper). */
  layout?: 'page' | 'embedded';
  /** When false, website label shows optional and parent `canSubmit` should not require URL. */
  websiteRequired?: boolean;
  submitButtonLabel?: string;
  /** Active dot for `DnaThreeDotStepper` when `layout === 'page'`. */
  stepperActiveIndex?: 0 | 1 | 2;
  /** Hide team size presets (e.g. team onboarding uses a default server-side). */
  hideTeamSize?: boolean;
  /** When set, show a small suggested-industry badge next to the Industry label. */
  industrySuggestTag?: 'ai' | 'heuristic' | null;
  /** When `canSubmit` is false, explains the first missing requirement (embedded team step). */
  submitDisabledHint?: string | null;
  /** Embedded team: navigate back (e.g. to path picker). */
  onBack?: () => void;
  /** When set, wizard save returns to final review instead of advancing the linear flow. */
  returnToFinalReview?: boolean;
  /** Specific sub-vertical (e.g. outbound SaaS for logistics) — stored in company_identity. */
  industrySubvertical?: string;
  onIndustrySubverticalChange?: (v: string) => void;
  companyStage?: string;
  onCompanyStageChange?: (v: string) => void;
  geography?: string;
  onGeographyChange?: (v: string) => void;
  headcountTotal?: string;
  onHeadcountTotalChange?: (v: string) => void;
  onboardingTeamCount?: string;
  onOnboardingTeamCountChange?: (v: string) => void;
  /** When stage pill "Other" is selected, user types the real stage here. */
  companyStageOther?: string;
  onCompanyStageOtherChange?: (v: string) => void;
  /** Embedded layout: control wizard index from parent (resume / persistence). */
  embeddedWizardIndex?: number;
  onEmbeddedWizardIndexChange?: (index: number) => void;
  /** Bump after server draft hydration so react-hook-form resets from props. */
  draftSyncVersion?: number;
  /** Cumulative context for LLM answer suggestions on profile questions. */
  suggestionContext?: OnboardingSuggestionContext;
  /** Called after sources are analyzed so parent can persist enrichment for later steps. */
  onSourcesAnalyzed?: (enrichment: Record<string, unknown>) => void;
  /** When true, sources were collected on `/onboarding` entry — wizard starts at company name. */
  sourcesCollectedExternally?: boolean;
}

function FloatingCompanyNameField({
  id,
  value,
  onChange,
  compact,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  compact?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const floated = focused || value.trim().length > 0;

  return (
    <div className="relative">
      <label
        htmlFor={id}
        className={cn(
          'pointer-events-none absolute left-2.5 z-[1] origin-left transition-all duration-200 ease-out sm:left-3',
          floated
            ? 'top-1.5 translate-y-0 rounded-full bg-[color:var(--color-primary-ghost)] px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-black dark:text-[color:var(--color-primary-text)] sm:top-2 sm:px-2 sm:text-[10px]'
            : cn('top-1/2 -translate-y-1/2 text-black dark:text-[color:var(--t2)]', compact ? 'text-xs' : 'text-sm'),
        )}
      >
        Company name
      </label>
      <input
        id={id}
        autoComplete="organization"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className={cn(
          'relative z-0 box-border w-full rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] text-sm text-[color:var(--t1)] outline-none transition-[padding,box-shadow] duration-200 placeholder:text-transparent focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)] focus-visible:ring-offset-0',
          compact
            ? floated
              ? 'h-10 px-2.5 pb-1 pt-5 sm:h-11 sm:px-3 sm:pb-1.5 sm:pt-5'
              : 'h-10 px-2.5 py-2 sm:h-11 sm:px-3'
            : floated
              ? 'h-14 px-3 pb-2 pt-6'
              : 'h-14 px-3 py-3',
        )}
        placeholder=" "
      />
    </div>
  );
}

function IndustryPillPicker({
  options,
  value,
  onChange,
  customVertical,
  onCustomVerticalChange,
  showCustom,
  onRequestOtherBranch,
  compact,
  suggestTag,
}: {
  options: IndustryOption[];
  value: string;
  onChange: (id: string) => void;
  customVertical: string;
  onCustomVerticalChange: (v: string) => void;
  showCustom: boolean;
  onRequestOtherBranch: () => void;
  compact?: boolean;
  suggestTag?: 'ai' | 'heuristic' | null;
}) {
  const showCustomField = value === 'other' || showCustom;

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <p className={cn('font-medium text-black dark:text-[color:var(--t1)]', compact ? 'text-xs' : 'text-sm')}>Industry</p>
        {suggestTag === 'ai' || suggestTag === 'heuristic' ? (
          <span className="rounded-md border border-[color:var(--color-success-border)] bg-[color:var(--color-success-ghost)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[color:var(--color-success)] sm:text-[10px]">
            Suggested
          </span>
        ) : null}
      </div>
      <p className={cn('text-[color:var(--t2)]', compact ? 'text-[10px] leading-snug' : 'text-xs leading-relaxed')}>
        We use this to shape practice scenarios and coaching to your market.
      </p>
      <div className={cn('mt-2 flex flex-wrap', compact ? 'gap-1.5' : 'gap-2')}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => {
              onChange(o.id);
              if (o.id !== 'other') onCustomVerticalChange('');
            }}
            className={cn(
              'rounded-full border font-medium transition-colors',
              compact ? 'px-2.5 py-1 text-[10px]' : 'px-4 py-2 text-sm',
              value === o.id
                ? 'border-[color:var(--color-success-border)] bg-[color:var(--color-success-ghost)] text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {showCustomField && value === 'other' ? (
        <div className={cn(compact ? 'mt-2' : 'mt-3')}>
          <Label htmlFor="dna-custom-ind-pill" className={cn('text-[color:var(--t2)]', compact ? 'text-[10px]' : 'text-xs')}>
            Describe your industry
          </Label>
          <Input
            id="dna-custom-ind-pill"
            value={customVertical}
            onChange={(e) => {
              onRequestOtherBranch();
              onCustomVerticalChange(e.target.value);
            }}
            placeholder="e.g. commercial solar"
            className={cn(
              'mt-1 rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)]',
              compact ? 'h-9 text-xs' : 'h-10 text-sm',
            )}
          />
        </div>
      ) : null}
    </div>
  );
}

const chipSize = (active: boolean) =>
  cn(
    'min-h-10 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-11 sm:px-3.5',
    active
      ? 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)]'
      : 'border-transparent bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  );

// ─── Embedded-specific schema, helpers, sub-components ───────────────────────

function makeEmbeddedSchema(websiteRequired: boolean) {
  return z
    .object({
      companyName: z
        .string()
        .min(1, 'Company name is required')
        .max(100, 'Keep it under 100 characters'),
      website: z.string(),
      whatSelling: z
        .string()
        .min(3, 'Add a short description')
        .max(8000, 'Keep it under 8000 characters'),
      verticalId: z.string().min(1, 'Select an industry'),
    })
    .superRefine((data, ctx) => {
      const raw = data.website.trim();
      if (websiteRequired) {
        if (!raw) {
          ctx.addIssue({
            code: 'custom',
            message: 'Website is required',
            path: ['website'],
          });
          return;
        }
      }
      if (!raw) return;
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      try {
        new URL(normalized);
      } catch {
        ctx.addIssue({
          code: 'custom',
          message: 'Enter a valid URL — include https://',
          path: ['website'],
        });
      }
    });
}

type EmbeddedFormValues = z.infer<ReturnType<typeof makeEmbeddedSchema>>;

function inputCls(hasError: boolean) {
  return cn(
    'w-full rounded-[9px] border bg-[color:var(--s2)] px-3.5 py-2.5 text-[13px] text-[color:var(--t1)]',
    'placeholder:text-[color:var(--t3)] outline-none transition-all duration-150',
    'focus:ring-2 focus:ring-[color:var(--color-primary)]/40 focus:border-[color:var(--color-primary)]',
    hasError
      ? 'border-[color:var(--r)]/50'
      : 'border-[color:var(--line)] hover:border-[color:var(--line2)]',
  );
}

/** Embedded team step — soft Duolingo-style blocks: flat fill, hairline ring, generous radius. */
function embInputCls(hasError: boolean) {
  return cn(
    'w-full min-h-[48px] rounded-2xl bg-[color:var(--s3)] px-4 py-3 text-[15px] font-normal leading-snug text-[color:var(--t1)]',
    'shadow-none ring-1 ring-[color:rgba(255,255,255,0.06)]',
    'placeholder:text-[color:color-mix(in_oklab,var(--t3)_88%,var(--t2)_12%)] placeholder:font-normal',
    'outline-none transition-[background-color,ring-color,box-shadow] duration-200',
    'hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,var(--s4)_45%)] hover:ring-[color:rgba(255,255,255,0.09)]',
    'focus-visible:bg-[color:var(--s4)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_30%,transparent)]',
    hasError
      ? 'ring-2 ring-[color:color-mix(in_oklab,var(--r)_55%,transparent)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--r)_35%,transparent)]'
      : '',
  );
}

function embHref(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

/** Vertical stack: label + control with breathable rhythm. */
const EMB_FIELD = 'flex flex-col gap-2';
/** Field label — sentence case, reads clearly above controls (not placeholder-toned). */
const EMB_LABEL = 'text-[13px] font-medium leading-snug tracking-[-0.01em] text-black dark:text-[color:var(--t1)]';
/** Group / section caption inside a card (Industry, Company stage, Files…). */
const EMB_GROUP = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]';
/** Column card title (Company identity, Sources). */
const EMB_CARD_TITLE = 'text-[15px] font-semibold tracking-[-0.02em] text-black dark:text-[color:var(--t1)]';
const EMB_CARD_SUB = 'mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]';
const EMB_HELP = 'text-[11px] leading-relaxed text-[color:var(--t2)]';
const HOW_YOU_SELL_STAGE_OPTIONS = [...HOW_YOU_SELL_OPTIONS] as const;

const EMBEDDED_WIZARD_STEPS = [
  {
    label: 'Sources',
    title: 'Tell us where to learn about your company',
    hint: 'Website, extra URLs, documents, and notes — we read these first, then suggest answers for the rest of setup.',
  },
  {
    label: 'Company',
    title: 'What is your company name?',
    hint: 'Legal or brand name — pick a suggestion or type your own.',
  },
  {
    label: 'Industry',
    title: 'Which industry are you in?',
    hint: 'Pick the closest option, or describe it in your own words.',
  },
  {
    label: 'Market niche',
    title: 'What is your market niche?',
    hint: 'Be specific — we suggest options from your sources.',
  },
] as const;

function isValidSourceUrl(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  try {
    new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return true;
  } catch {
    return false;
  }
}

export function hasCompanySourcesInput(input: {
  website: string;
  linkedUrls: string[];
  docCount: number;
  notes: string;
}): boolean {
  return (
    isValidSourceUrl(input.website) ||
    input.linkedUrls.length > 0 ||
    input.docCount > 0 ||
    input.notes.trim().length >= 8
  );
}

const WIZARD_CONTENT_COUNT = EMBEDDED_WIZARD_STEPS.length;
const WIZARD_REVIEW_INDEX = WIZARD_CONTENT_COUNT;
const STAGE_WIDE_OPTIONS = HOW_YOU_SELL_STAGE_OPTIONS.map((s) => ({ id: s, label: s }));

const embGhostBtn =
  'inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)]/90 px-3 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:color-mix(in_oklab,var(--t3)_22%,var(--line2)_78%)] hover:bg-[color:var(--s4)]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]/40 disabled:cursor-not-allowed disabled:opacity-45';

const embPrimarySoftBtn =
  'inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-[color:var(--color-primary-border)] bg-[color:var(--color-primary-ghost)] px-3 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--color-primary)]/16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]/35 disabled:cursor-not-allowed disabled:opacity-45';

// ─── Shared sub-components ────────────────────────────────────────────────────

/** Plain-language reason a company-setup question is not yet complete (shown on a blocked Next). */
function companyStepBlockHint(logical: number): string {
  switch (logical) {
    case 0:
      return 'Add a website, links, documents, or notes so we can read your company.';
    case 1:
      return 'Enter your company name.';
    case 2:
      return 'Pick your industry (and name it if you chose Other).';
    case 3:
      return 'Add your specific niche or sub-industry.';
    default:
      return 'Complete this question to continue.';
  }
}

/** Optional extra detail below each question — LLM pre-fill via suggestion pipeline. */
function StepAddendumField({
  id,
  value,
  onChange,
  onUpload,
  questionKey,
  suggestionContext,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  onUpload: () => void;
  questionKey: string;
  suggestionContext?: OnboardingSuggestionContext | null;
  disabled?: boolean;
}) {
  const attachControl = (
    <button
      type="button"
      onClick={onUpload}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
      aria-label="Attach file"
      title="Upload PDF or DOCX"
    >
      <Paperclip className="h-3.5 w-3.5" aria-hidden />
    </button>
  );

  return (
    <div className="mt-6 border-t border-[color:var(--line)] pt-5">
      <p className={cn(onbOptionalSectionLabel, 'mb-1')}>
        Is this accurate?
      </p>
      <p className={cn(onbFieldHelp, 'mb-2.5')}>
        Confirm the answer above is correct, and add any missing details.
      </p>
      {suggestionContext ? (
        <OnboardingSuggestionField
          stepKey="company_setup"
          questionKey={questionKey}
          context={suggestionContext}
          value={value}
          onChange={onChange}
          rows={4}
          placeholder="e.g. we sell to VPs of Ops at 200–2k employee manufacturers in the US Midwest…"
          disabled={disabled}
          autoApplyFirst={false}
          expandTitle="Add details"
          expandDescription="Confirm the answer above is correct, and add any missing details."
          attachControl={attachControl}
        />
      ) : (
        <div className="relative">
          <OnboardingExpandableTextField
            id={id}
            value={value}
            onChange={onChange}
            placeholder="e.g. we sell to VPs of Ops at 200–2k employee manufacturers in the US Midwest…"
            modalTitle="Add details"
            modalDescription="Confirm the answer above is correct, and add any missing details."
            previewLines={2}
            attachControl={attachControl}
          />
        </div>
      )}
    </div>
  );
}

function companySetupAddendumKey(logicalIndex: number): string | null {
  switch (logicalIndex) {
    case 1:
      return 'organization_name_detail';
    case 2:
      return 'industry_detail';
    case 3:
      return 'market_niche_detail';
    default:
      return null;
  }
}

/** Upload icon button positioned absolute inside an input container. */
function InlineUploadBtn({ onUpload }: { onUpload: () => void }) {
  return (
    <button
      type="button"
      onClick={onUpload}
      className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]"
      aria-label="Attach file"
      title="Upload PDF or DOCX"
    >
      <Paperclip className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Compact chip list of attached files + URLs shown inline below every step. */
function FilePills({
  docFiles,
  linkedUrls,
  onRemoveDoc,
  onRemoveUrl,
}: {
  docFiles: { id: string; file: File }[];
  linkedUrls: string[];
  onRemoveDoc: (id: string) => void;
  onRemoveUrl: (u: string) => void;
}) {
  if (docFiles.length === 0 && linkedUrls.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {docFiles.map(({ id, file }) => (
        <span
          key={id}
          className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[11px] text-[color:var(--t1)]"
        >
          <FileText className="h-3 w-3 shrink-0 text-[color:var(--t2)]" aria-hidden />
          <span className="max-w-[110px] truncate">{file.name}</span>
          <button
            type="button"
            onClick={() => onRemoveDoc(id)}
            className="ml-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:text-[color:var(--r)]"
            aria-label={`Remove ${file.name}`}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      ))}
      {linkedUrls.map((u) => (
        <span
          key={u}
          className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[11px] text-[color:var(--color-primary)]"
        >
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
          <span className="max-w-[110px] truncate">{u}</span>
          <button
            type="button"
            onClick={() => onRemoveUrl(u)}
            className="ml-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:text-[color:var(--r)]"
            aria-label="Remove URL"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      ))}
    </div>
  );
}

// ─── Main embedded view ───────────────────────────────────────────────────────

/** Team shell: full-viewport wizard — one question at a time, everything fits the screen. */
function EmbeddedTeamCreateView(props: CompanyDnaCreateScreenProps) {
  const {
    organizationName,
    onOrganizationNameChange,
    industryOptions,
    verticalId,
    onVerticalChange,
    customVertical,
    onCustomVerticalChange,
    showAddIndustry,
    onShowAddIndustry,
    whatSelling,
    onWhatSellingChange,
    primaryUrl,
    onPrimaryUrlChange,
    linkedUrls,
    urlDraft,
    onUrlDraftChange,
    onAddLinkedUrl,
    onRemoveLinkedUrl,
    docFiles,
    docUploadError,
    fileInputRef,
    onAddDocFiles,
    onRemoveDocFile,
    extraNotes,
    onExtraNotesChange,
    busy,
    canSubmit,
    onSubmit,
    websiteRequired = true,
    submitButtonLabel = 'Create Identification',
    industrySuggestTag = null,
    onBack,
    returnToFinalReview = false,
    submitDisabledHint = null,
    industrySubvertical = '',
    onIndustrySubverticalChange,
    companyStage = '',
    onCompanyStageChange,
    geography = '',
    onGeographyChange,
    headcountTotal = '',
    onHeadcountTotalChange,
    onboardingTeamCount = '',
    onOnboardingTeamCountChange,
    companyStageOther = '',
    onCompanyStageOtherChange,
    draftSyncVersion = 0,
    embeddedWizardIndex,
    onEmbeddedWizardIndexChange,
    suggestionContext,
    onSourcesAnalyzed,
    sourcesCollectedExternally = false,
  } = props;

  const stepOffset = sourcesCollectedExternally ? 1 : 0;
  const activeContentCount = WIZARD_CONTENT_COUNT - stepOffset;
  const activeReviewIndex = activeContentCount;

  const embeddedSchemaResolved = useMemo(() => makeEmbeddedSchema(websiteRequired), [websiteRequired]);

  const [enrichMsg, setEnrichMsg] = useState<string | null>(null);
  const enrichKeyRef = useRef('');
  const enrichAppliedRef = useRef('');

  const hasExternalEnrichment = Boolean(
    sourcesCollectedExternally ||
      (suggestionContext?.enrichment &&
        typeof suggestionContext.enrichment === 'object' &&
        (suggestionContext.enrichment as Record<string, unknown>).ai_analysis),
  );

  const {
    register,
    handleSubmit,
    control,
    watch,
    trigger,
    reset,
    setValue,
    formState: { errors },
  } = useForm<EmbeddedFormValues>({
    resolver: zodResolver(embeddedSchemaResolved),
    defaultValues: {
      companyName: organizationName,
      website: primaryUrl,
      whatSelling: whatSelling,
      verticalId: verticalId || '',
    },
    mode: 'onTouched',
  });

  const { field: industryField } = useController({ name: 'verticalId', control });

  const watched = watch();
  const debouncedCompanyName = useDebounce((watched.companyName || organizationName).trim(), 700);
  const debouncedWebsite = useDebounce((watched.website || primaryUrl).trim(), 900);

  const [uncontrolledWizard, setUncontrolledWizard] = useState(0);
  const wizardControlled = embeddedWizardIndex !== undefined;
  const wizardIndex = wizardControlled ? embeddedWizardIndex : uncontrolledWizard;
  const logicalIndex = wizardIndex + stepOffset;

  const setWizardIndexResolved = useCallback(
    (update: number | ((prev: number) => number)) => {
      const cur = wizardIndex;
      let next = typeof update === 'function' ? update(cur) : update;
      if (next < 0) next = 0;
      if (next > activeReviewIndex) next = activeReviewIndex;
      if (!wizardControlled) setUncontrolledWizard(next);
      onEmbeddedWizardIndexChange?.(next);
    },
    [wizardControlled, wizardIndex, onEmbeddedWizardIndexChange, activeReviewIndex],
  );

  useEffect(() => {
    if (!draftSyncVersion) return;
    reset({
      companyName: organizationName,
      website: primaryUrl,
      whatSelling: whatSelling,
      verticalId: verticalId || '',
    });
  }, [draftSyncVersion, reset, organizationName, primaryUrl, whatSelling, verticalId]);

  const [maxReachedStep, setMaxReachedStep] = useState(0);
  const [stepAddenda, setStepAddenda] = useState<string[]>(() => Array(WIZARD_CONTENT_COUNT).fill(''));

  useEffect(() => {
    setMaxReachedStep((m) => Math.max(m, wizardIndex));
  }, [wizardIndex]);

  const applyEnrichmentPatch = useCallback(
    (patch: ReturnType<typeof buildProfileEnrichmentPatch>) => {
      if (patch.whatSelling?.trim()) {
        const next = patch.whatSelling.trim();
        onWhatSellingChange(next);
        setValue('whatSelling', next, { shouldValidate: true });
      }
      if (patch.customVertical?.trim()) onCustomVerticalChange(patch.customVertical.trim());
      if (patch.industrySubvertical?.trim()) onIndustrySubverticalChange?.(patch.industrySubvertical.trim());
      if (patch.companyStage) onCompanyStageChange?.(patch.companyStage);
      if (patch.howYouSellOther?.trim()) onCompanyStageOtherChange?.(patch.howYouSellOther.trim());
      if (patch.geography?.trim()) onGeographyChange?.(patch.geography.trim());
      if (patch.headcountTotal?.trim()) onHeadcountTotalChange?.(patch.headcountTotal.trim());
    },
    [
      onWhatSellingChange,
      setValue,
      onIndustrySubverticalChange,
      onCustomVerticalChange,
      onCompanyStageChange,
      onCompanyStageOtherChange,
      onGeographyChange,
      onHeadcountTotalChange,
    ],
  );

  useEffect(() => {
    if (hasExternalEnrichment) return;
    if (wizardIndex < 1) return;
    if (!debouncedWebsite || !isValidEnrichmentUrl(debouncedWebsite)) return;
    const name = debouncedCompanyName || organizationName.trim() || 'Company';
    const key = enrichmentRequestKey(name, debouncedWebsite);
    if (enrichKeyRef.current === key) return;

    let cancelled = false;
    const run = async () => {
      try {
        const { data, error } = await analyzeCompany({
          company_name: name,
          website_url: debouncedWebsite,
        });
        if (cancelled || error || !data) return;
        enrichKeyRef.current = key;
        const patch = buildProfileEnrichmentPatch(data, {
          companyName: debouncedCompanyName,
          verticalId: industryField.value || verticalId,
          customVertical,
          industrySubvertical,
          companyStage,
          whatSelling: watched.whatSelling || whatSelling,
          geography,
          headcountTotal,
        });
        if (Object.keys(patch).length > 0) {
          applyEnrichmentPatch(patch);
        }
      } catch {
        /* silent background enrich */
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [
    debouncedWebsite,
    debouncedCompanyName,
    organizationName,
    industryField.value,
    verticalId,
    customVertical,
    industrySubvertical,
    companyStage,
    watched.whatSelling,
    whatSelling,
    geography,
    headcountTotal,
    applyEnrichmentPatch,
    wizardIndex,
    hasExternalEnrichment,
  ]);

  useEffect(() => {
    const enrich = suggestionContext?.enrichment;
    if (!enrich || typeof enrich !== 'object') return;
    const aiRaw = (enrich as Record<string, unknown>).ai_analysis;
    if (!aiRaw || typeof aiRaw !== 'object') return;

    const token = JSON.stringify(enrich.sources_analyzed ?? aiRaw);
    if (enrichAppliedRef.current === token) return;
    enrichAppliedRef.current = token;

    const patch = buildProfileEnrichmentPatch(aiRaw as AnalyzeCompanyResult, {
      companyName: organizationName || watched.companyName,
      verticalId: industryField.value || verticalId,
      customVertical,
      industrySubvertical,
      companyStage,
      whatSelling: watched.whatSelling || whatSelling,
      geography,
      headcountTotal,
    });
    if (Object.keys(patch).length > 0) {
      applyEnrichmentPatch(patch);
    }
  }, [
    suggestionContext?.enrichment,
    organizationName,
    watched.companyName,
    watched.whatSelling,
    industryField,
    verticalId,
    customVertical,
    industrySubvertical,
    companyStage,
    whatSelling,
    geography,
    headcountTotal,
    applyEnrichmentPatch,
  ]);

  useEffect(() => {
    if (!sourcesCollectedExternally && !hasExternalEnrichment) return;
    if (verticalId && industryField.value !== verticalId) {
      industryField.onChange(verticalId);
    }
    const name = organizationName.trim();
    if (name && (watched.companyName || '').trim() !== name) {
      setValue('companyName', name, { shouldValidate: true });
    }
  }, [
    sourcesCollectedExternally,
    hasExternalEnrichment,
    verticalId,
    organizationName,
    industryField,
    setValue,
    watched.companyName,
  ]);

  /** Pre-fill describe + extra-detail fields from enrichment/heuristics (all wizard steps). */
  useEffect(() => {
    const enrich = suggestionContext?.enrichment;
    if (!enrich || typeof enrich !== 'object') return;
    const ai = (enrich as Record<string, unknown>).ai_analysis;
    if (!ai || typeof ai !== 'object') return;

    const suggestFor = (questionKey: string): string => {
      const cached = getCachedOnboardingSuggestions('company_setup', questionKey);
      return pickBestSuggestion([
        ...(cached?.suggestions ?? []),
        ...heuristicOnboardingSuggestions('company_setup', questionKey, suggestionContext),
      ]);
    };

    const syncIndustryChipFromText = (text: string) => {
      const inferred = inferCanonicalIndustryIdFromPayload({ industry_label: text });
      if (!inferred || industryField.value === inferred) return;
      industryField.onChange(inferred);
      onVerticalChange(inferred);
    };

    const run = () => {
      // Pre-fill only the main answer (industry). The "Is this accurate?" addendum
      // fields are intentionally left empty so we don't repeat the answer back to the user.
      if (!customVertical.trim()) {
        const desc = suggestFor('industry_description');
        if (desc) {
          onCustomVerticalChange(desc);
          syncIndustryChipFromText(desc);
        }
      }
    };

    run();
    return subscribeOnboardingSuggestionCache(run);
  }, [
    suggestionContext,
    sourcesCollectedExternally,
    customVertical,
    onCustomVerticalChange,
    industryField,
    onVerticalChange,
  ]);

  const mergeWizardAddendaToNotes = useCallback(() => {
    const piece = stepAddenda
      .map((s, i) => (s.trim() ? `— ${EMBEDDED_WIZARD_STEPS[i].label} (additional)\n${s.trim()}` : ''))
      .filter(Boolean)
      .join('\n\n');
    if (!piece) return;
    const start = '<!-- salesnest-profile-wizard -->';
    const end = '<!-- /salesnest-profile-wizard -->';
    const wrapped = `${start}\n${piece}\n${end}`;
    const base = extraNotes.trim();
    const stripped = base.replace(new RegExp(`${start}[\\s\\S]*?${end}`, 'm'), '').trim();
    onExtraNotesChange(stripped ? `${stripped}\n\n${wrapped}` : wrapped);
  }, [stepAddenda, extraNotes, onExtraNotesChange]);

  const isStepValid = useCallback(
    (idx: number): boolean => {
      const w = watched;
      const logical = idx + stepOffset;
      switch (logical) {
        case 0:
          return hasCompanySourcesInput({
            website: w.website,
            linkedUrls,
            docCount: docFiles.length,
            notes: extraNotes,
          });
        case 1:
          return w.companyName.trim().length >= 1;
        case 2:
          if (!w.verticalId) return false;
          if (w.verticalId === 'other' && customVertical.trim().length < 2) return false;
          return true;
        case 3:
          return industrySubvertical.trim().length >= 2 && !isPlaceholderAnswer(industrySubvertical);
        default:
          return true;
      }
    },
    [watched, linkedUrls, docFiles.length, extraNotes, customVertical, industrySubvertical, stepOffset],
  );

  const [nextAttempted, setNextAttempted] = useState(false);
  useEffect(() => { setNextAttempted(false); }, [wizardIndex]);

  const analyzeSources = useCallback(async (): Promise<boolean> => {
    setEnrichMsg(null);
    try {
      const site = embHref((watched.website || primaryUrl).trim());
      const name = (watched.companyName || organizationName).trim() || 'Company';

      const result = await runOnboardingSourceAnalysis({
        website: site,
        linkedUrls,
        docFiles,
        extraNotes,
        companyName: name,
        snapshot: {
          verticalId: industryField.value || verticalId,
          customVertical,
          industrySubvertical,
          companyStage,
          whatSelling: watched.whatSelling || whatSelling,
          geography,
          headcountTotal,
        },
      });

      if (!result.ok) {
        setEnrichMsg(result.errorMessage ?? `Could not read a document. Try another PDF or DOCX.`);
        return false;
      }

      if (result.errorMessage && !result.analyzeData) {
        setEnrichMsg(result.errorMessage);
        onSourcesAnalyzed?.(result.enrichment);
        return true;
      }

      if (Object.keys(result.patch).length > 0) applyEnrichmentPatch(result.patch);

      const curSell = (watched.whatSelling || whatSelling || '').trim();
      if (!result.patch.whatSelling && result.mergedPitch && !curSell) {
        onWhatSellingChange(result.mergedPitch.slice(0, 7800));
      }

      const icp = result.analyzeData
        ? [result.analyzeData.icp_description, (result.analyzeData.prospect_roles || []).join(', ')]
            .filter(Boolean)
            .join('\n')
        : '';
      if (icp && !extraNotes.trim()) onExtraNotesChange(icp.trim().slice(0, 8000));

      onSourcesAnalyzed?.(result.enrichment);

      setEnrichMsg(
        result.errorMessage ?? analyzeSuccessMessage(result.enrichment),
      );
      return true;
    } catch {
      return false;
    }
  }, [
    docFiles,
    watched.companyName,
    watched.website,
    watched.whatSelling,
    primaryUrl,
    linkedUrls,
    organizationName,
    extraNotes,
    industryField.value,
    verticalId,
    customVertical,
    industrySubvertical,
    companyStage,
    whatSelling,
    geography,
    headcountTotal,
    applyEnrichmentPatch,
    onWhatSellingChange,
    onExtraNotesChange,
    onSourcesAnalyzed,
  ]);

  const goNext = useCallback(async () => {
    if (returnToFinalReview) {
      if (wizardIndex === 0) {
        if (!isStepValid(0)) return;
        void onSubmit();
        return;
      }
      if (!isStepValid(wizardIndex)) return;
      void onSubmit();
      return;
    }
    if (!isStepValid(wizardIndex)) return;
    if (logicalIndex === 0) {
      const ok = await analyzeSources();
      if (!ok) return;
    }
    if (wizardIndex < activeContentCount - 1) {
      setWizardIndexResolved((i) => i + 1);
    } else {
      setWizardIndexResolved(activeReviewIndex);
    }
  }, [wizardIndex, logicalIndex, isStepValid, setWizardIndexResolved, returnToFinalReview, onSubmit, analyzeSources, activeContentCount, activeReviewIndex]);

  const goPrev = useCallback(() => {
    if (returnToFinalReview) {
      onBack?.();
      return;
    }
    if (wizardIndex === activeReviewIndex) {
      setWizardIndexResolved(activeContentCount - 1);
      return;
    }
    if (wizardIndex > 0) setWizardIndexResolved((i) => i - 1);
  }, [wizardIndex, setWizardIndexResolved, returnToFinalReview, onBack, activeReviewIndex, activeContentCount]);

  const handleHeaderBack = useCallback(() => {
    if (returnToFinalReview) {
      onBack?.();
      return;
    }
    if (wizardIndex > 0 || wizardIndex === activeReviewIndex) {
      goPrev();
      return;
    }
    onBack?.();
  }, [wizardIndex, goPrev, onBack, returnToFinalReview, activeReviewIndex]);

  const runWebProfile = useCallback(async () => {
    setEnrichMsg(null);
    try {
      const name = (watched.companyName || organizationName).trim() || 'Company';
      const site = (watched.website || primaryUrl).trim();
      const urlHints = linkedUrls.map((u) => embHref(u)).filter(Boolean).join('\n');
      const sub = (industrySubvertical || '').trim();
      const ctx = [watched.whatSelling, sub, extraNotes, urlHints ? `Extra URLs:\n${urlHints}` : '']
        .filter(Boolean)
        .join('\n\n');
      const { data, error } = await analyzeCompany({
        company_name: name,
        website_url: site || undefined,
        product_description: ctx || undefined,
      });
      if (error || !data) {
        setEnrichMsg(error ?? 'Could not analyze web sources');
        return;
      }
      const pitch = [data.core_value_proposition, data.company_description].filter(Boolean).join(' — ').slice(0, 220);
      const patch = buildProfileEnrichmentPatch(data, {
        companyName: (watched.companyName || organizationName).trim(),
        verticalId: industryField.value || verticalId,
        customVertical,
        industrySubvertical,
        companyStage,
        whatSelling: watched.whatSelling || whatSelling,
        geography,
        headcountTotal,
      });
      const curSell = (watched.whatSelling || whatSelling || '').trim();
      if (!patch.whatSelling && pitch && !curSell) onWhatSellingChange(pitch.slice(0, 7800));
      else if (patch.whatSelling) applyEnrichmentPatch(patch);
      else if (Object.keys(patch).length > 0) applyEnrichmentPatch(patch);
      const icp = [data.icp_description, (data.prospect_roles || []).join(', ')].filter(Boolean).join('\n');
      if (icp && !extraNotes.trim()) {
        onExtraNotesChange(icp.trim().slice(0, 8000));
      }
      setEnrichMsg(
        data.website_scraped
          ? 'Prefilled answers from your site and URLs — edit anything that looks off.'
          : 'Added profile hints from available sources.',
      );
    } catch {
      /* silent */
    }
  }, [
    watched.companyName,
    watched.website,
    watched.whatSelling,
    organizationName,
    primaryUrl,
    linkedUrls,
    industrySubvertical,
    extraNotes,
    whatSelling,
    onWhatSellingChange,
    onExtraNotesChange,
    applyEnrichmentPatch,
    industryField.value,
    verticalId,
    customVertical,
    companyStage,
    geography,
    headcountTotal,
  ]);

  const previewDoc = (file: File) => {
    const u = URL.createObjectURL(file);
    window.open(u, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(u), 120_000);
  };

  const reviewSummaryItems = useMemo(() => {
    const w = watched;
    const industryLine = [
      industryOptions.find((o) => o.id === w.verticalId)?.label ?? w.verticalId,
      customVertical.trim(),
    ].filter(Boolean).join(' — ');

    const sourceParts = [
      w.website.trim(),
      linkedUrls.length ? `${linkedUrls.length} extra URL${linkedUrls.length === 1 ? '' : 's'}` : '',
      docFiles.length ? `${docFiles.length} document${docFiles.length === 1 ? '' : 's'}` : '',
      extraNotes.trim() ? 'Notes included' : '',
    ].filter(Boolean);

    const profileItems = [
      { stepIndex: sourcesCollectedExternally ? 0 : 1, value: w.companyName.trim() },
      { stepIndex: sourcesCollectedExternally ? 1 : 2, value: industryLine },
      { stepIndex: sourcesCollectedExternally ? 2 : 3, value: industrySubvertical.trim() },
    ];
    if (sourcesCollectedExternally) return profileItems;
    return [
      { stepIndex: 0, value: sourceParts.join(' · ') || '—' },
      ...profileItems,
    ];
  }, [
    watched,
    industryOptions,
    customVertical,
    industrySubvertical,
    linkedUrls.length,
    docFiles.length,
    extraNotes,
    sourcesCollectedExternally,
  ]);

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]">
      {/* Hidden file input — always mounted */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        onChange={(e) => {
          onAddDocFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <form
        noValidate
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || wizardIndex >= activeReviewIndex) return;
          const el = e.target as HTMLElement | null;
          if (el?.tagName === 'TEXTAREA') return;
          e.preventDefault();
        }}
        onSubmit={handleSubmit(async () => {
          flushSync(() => { mergeWizardAddendaToNotes(); });
          await Promise.resolve(onSubmit());
        })}
        className="flex h-full min-h-0 flex-1 flex-col px-4 pt-2 pb-4 sm:px-6 sm:pt-3 sm:pb-5"
      >
        {/* ── Compact header ── */}
        <div className="shrink-0 pb-5">
          {onBack ? (
            <button
              type="button"
              onClick={handleHeaderBack}
              className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Back
            </button>
          ) : null}
          <h1 className="mt-0.5 text-[13px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">
            {sourcesCollectedExternally ? 'Company setup' : logicalIndex === 0 ? 'Company sources' : 'Company setup'}
          </h1>
        </div>

        {/* ── Step dot nav ── */}
        <div className="mb-3 flex items-center gap-1.5" role="navigation" aria-label="Profile questions">
          {Array.from({ length: activeReviewIndex + 1 }).map((_, i) => (
            <button
              key={i}
              type="button"
              aria-current={wizardIndex === i ? 'step' : undefined}
              aria-label={i === activeReviewIndex ? 'Review and submit' : `Question ${i + 1}`}
              disabled={i > maxReachedStep}
              onClick={() => { if (i <= maxReachedStep) setWizardIndexResolved(i); }}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]/40',
                wizardIndex === i
                  ? 'w-6 bg-[color:var(--color-primary)]'
                  : 'w-1.5 bg-[color:var(--t3)] opacity-40',
                i <= maxReachedStep ? 'cursor-pointer' : 'cursor-not-allowed opacity-20',
              )}
            />
          ))}
        </div>

        {/* ── Card: scrollable body + nav flush to card bottom ── */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {wizardIndex < activeReviewIndex ? (
            <>

              {/* Q counter + progress bar */}
              <div className="mb-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[color:var(--t2)]">
                    Question {wizardIndex + 1}
                    <span className="text-[color:var(--t3)]"> of {activeContentCount}</span>
                    <span className="text-[color:var(--t3)]"> · company setup</span>
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">
                    {EMBEDDED_WIZARD_STEPS[logicalIndex].label}
                  </span>
                </div>
                <div className="h-0.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--color-primary)] transition-[width] duration-500 ease-out"
                    style={{ width: `${((wizardIndex + 1) / activeContentCount) * 100}%` }}
                  />
                </div>
              </div>

              {/* Question title + hint */}
              <h2 className={cn(onbWizardQuestionTitle, 'mt-1')}>
                {EMBEDDED_WIZARD_STEPS[logicalIndex].title}
              </h2>
              {(EMBEDDED_WIZARD_STEPS[logicalIndex].hint) ? (
                <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {EMBEDDED_WIZARD_STEPS[logicalIndex].hint}
                </p>
              ) : null}

              {/* ── Main answer control ── */}
              <div className="mt-4 flex flex-col gap-4">

                {/* Step 0 — Sources */}
                {logicalIndex === 0 ? (
                  <CompanySourcesPanel
                    primaryUrl={watched.website || primaryUrl}
                    onPrimaryUrlChange={(v) => {
                      onPrimaryUrlChange(v);
                      setValue('website', v, { shouldValidate: true });
                    }}
                    websiteError={
                      watched.website.trim() && !isValidSourceUrl(watched.website) ? 'Enter a valid URL — include https://' : null
                    }
                    linkedUrls={linkedUrls}
                    urlDraft={urlDraft}
                    onUrlDraftChange={onUrlDraftChange}
                    onAddLinkedUrl={onAddLinkedUrl}
                    onRemoveLinkedUrl={onRemoveLinkedUrl}
                    docFiles={docFiles}
                    docUploadError={docUploadError}
                    fileInputRef={fileInputRef}
                    onAddDocFiles={onAddDocFiles}
                    onRemoveDocFile={onRemoveDocFile}
                    extraNotes={extraNotes}
                    onExtraNotesChange={onExtraNotesChange}
                    analyzing={false}
                    analyzeMessage={null}
                  />
                ) : null}

                {/* Step 1 — Company name */}
                {logicalIndex === 1 ? (
                  suggestionContext ? (
                    <OnboardingSuggestionField
                      stepKey="company_setup"
                      questionKey="organization_name"
                      context={suggestionContext}
                      value={watched.companyName || organizationName}
                      onChange={(v) => {
                        onOrganizationNameChange(v);
                        setValue('companyName', v, { shouldValidate: true });
                      }}
                      multiline={false}
                      placeholder="e.g. Acme Corp"
                      disabled={busy}
                    />
                  ) : (
                    <div className={EMB_FIELD}>
                      <label htmlFor="emb-company" className={EMB_LABEL}>Company name</label>
                      <div className="relative">
                        <input
                          id="emb-company"
                          type="text"
                          placeholder="e.g. Acme Corp"
                          autoComplete="organization"
                          aria-invalid={!!errors.companyName}
                          {...register('companyName', { onChange: (e) => onOrganizationNameChange(e.target.value) })}
                          className={cn(embInputCls(!!errors.companyName), 'pr-10')}
                        />
                        <InlineUploadBtn onUpload={() => fileInputRef.current?.click()} />
                      </div>
                      {errors.companyName ? (
                        <p role="alert" className="text-[11px] text-[color:var(--r)]">{errors.companyName.message}</p>
                      ) : null}
                    </div>
                  )
                ) : null}

                {/* Step 2 — Industry */}
                {logicalIndex === 2 ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={EMB_GROUP}>Pick one</span>
                      {industrySuggestTag === 'ai' || industrySuggestTag === 'heuristic' ? (
                        <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[color:color-mix(in_oklab,var(--t2)_5%,var(--t1)_95%)]">Suggested</span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select industry">
                      {industryOptions.map((o) => {
                        const active = industryField.value === o.id;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              industryField.onChange(o.id);
                              onVerticalChange(o.id);
                              if (o.id === 'other') onShowAddIndustry();
                            }}
                            className={cn(onbChoiceChip, active ? onbChoiceChipActive : onbChoiceChipInactive)}
                          >
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className={EMB_FIELD}>
                      <label htmlFor="emb-custom-ind" className={EMB_LABEL}>Or describe in your own words</label>
                      {suggestionContext ? (
                        <OnboardingSuggestionField
                          stepKey="company_setup"
                          questionKey="industry_description"
                          context={suggestionContext}
                          value={customVertical}
                          onChange={onCustomVerticalChange}
                          placeholder="e.g. commercial solar installation"
                          expandDescription="Short phrase if none of the chips fit."
                          disabled={busy}
                          expandTitle="Industry description"
                          attachControl={<InlineUploadBtn onUpload={() => fileInputRef.current?.click()} />}
                        />
                      ) : (
                        <div className="relative">
                          <input
                            id="emb-custom-ind"
                            value={customVertical}
                            onChange={(e) => {
                              const v = e.target.value;
                              onCustomVerticalChange(v);
                              if (v.trim()) {
                                industryField.onChange('other');
                                onVerticalChange('other');
                                onShowAddIndustry();
                              }
                            }}
                            placeholder="e.g. commercial solar installation"
                            className={cn(embInputCls(false), 'pr-10')}
                          />
                          <InlineUploadBtn onUpload={() => fileInputRef.current?.click()} />
                        </div>
                      )}
                    </div>
                    {errors.verticalId ? (
                      <p role="alert" className="text-[11px] text-[color:var(--r)]">{errors.verticalId.message}</p>
                    ) : null}
                  </div>
                ) : null}

                {/* Step 3 — Market niche */}
                {logicalIndex === 3 ? (
                  suggestionContext ? (
                    <OnboardingSuggestionField
                      stepKey="company_setup"
                      questionKey="market_niche"
                      context={suggestionContext}
                      value={industrySubvertical}
                      onChange={(v) => onIndustrySubverticalChange?.(v)}
                      rows={4}
                      placeholder='e.g. "Outbound sales SaaS for mid-market logistics"'
                      disabled={busy}
                      attachControl={
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s3)]"
                          aria-label="Attach file"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                        </button>
                      }
                    />
                  ) : (
                    <div className={EMB_FIELD}>
                      <label htmlFor="emb-subvertical" className={EMB_LABEL}>Market niche</label>
                      <div className="relative">
                        <textarea
                          id="emb-subvertical"
                          rows={3}
                          value={industrySubvertical}
                          onChange={(e) => onIndustrySubverticalChange?.(e.target.value)}
                          placeholder='e.g. "Outbound sales SaaS for mid-market logistics"'
                          className={cn(embInputCls(false), 'min-h-[80px] resize-y pb-9 text-[14px] leading-relaxed')}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="absolute bottom-2.5 right-2.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]"
                          aria-label="Attach file" title="Upload PDF or DOCX"
                        >
                          <Paperclip className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                      <OnboardingWordCount text={industrySubvertical} />
                    </div>
                  )
                ) : null}

              </div>{/* end main answer */}

              {/* ── Additional context — profile questions only ── */}
              {logicalIndex > 0 && wizardIndex < activeContentCount ? (
                <div>
                  <StepAddendumField
                    id={`wiz-ctx-${wizardIndex}`}
                    value={stepAddenda[wizardIndex] ?? ''}
                    onChange={(v) => setStepAddenda((p) => { const n = [...p]; n[wizardIndex] = v; return n; })}
                    onUpload={() => fileInputRef.current?.click()}
                    questionKey={companySetupAddendumKey(logicalIndex) ?? 'market_niche_detail'}
                    suggestionContext={suggestionContext}
                    disabled={busy}
                  />
                </div>
              ) : null}

              {logicalIndex > 0 ? (
                <FilePills
                  docFiles={docFiles}
                  linkedUrls={linkedUrls}
                  onRemoveDoc={onRemoveDocFile}
                  onRemoveUrl={onRemoveLinkedUrl}
                />
              ) : null}
              {wizardIndex > 0 && docFiles.length === 0 && linkedUrls.length === 0 ? (
                <p className="mt-4 text-[11px] text-[color:var(--t3)]">
                  <Paperclip className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden />
                  Attach PDF or DOCX from any field if you have more context.
                </p>
              ) : null}

            </>
          ) : (
            /* ── Review screen ── */
            <div className="pb-2 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                Ready to submit
              </p>
              <h2 className="mt-2 text-[1.6rem] font-semibold leading-[1.15] tracking-[-0.035em] text-black dark:text-[color:var(--t1)] sm:text-[1.85rem]">
                Review your company profile
              </h2>
              <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[color:var(--t2)] sm:text-[16px]">
                Each card shows the question and your answer. Tap edit on a card to jump back and change it before we
                save your company profile.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:gap-3.5">
                {reviewSummaryItems.map(({ stepIndex, value }) => {
                  const meta = EMBEDDED_WIZARD_STEPS[stepIndex];
                  return (
                    <TeamBlockReviewRow
                      key={stepIndex}
                      sectionLabel={meta?.label ?? 'Section'}
                      questionTitle={meta?.title}
                      valueDisplay={value}
                      onEdit={() => setWizardIndexResolved(stepIndex)}
                      valueClassName={cn(
                        stepIndex === 3 && 'whitespace-pre-wrap break-words',
                        stepIndex === 0 && 'break-words',
                      )}
                    />
                  );
                })}
              </div>
            </div>
          )}
            </div>

            <div className="shrink-0 bg-[color:var(--s2)] px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:px-5 sm:pt-5 sm:pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
              {wizardIndex < activeReviewIndex ? (
                <div className="flex flex-col gap-1.5">
                  {nextAttempted && !isStepValid(wizardIndex) ? (
                    <p className="text-[11px] font-medium leading-snug text-[color:var(--r,#ef4444)] sm:text-right" role="alert">
                      {companyStepBlockHint(wizardIndex + stepOffset)}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={goPrev}
                      disabled={!returnToFinalReview && wizardIndex === 0}
                      className="inline-flex h-11 min-w-[92px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-[14px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-[background-color,opacity] hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s4)_50%)] disabled:pointer-events-none disabled:opacity-35"
                    >
                      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                      {returnToFinalReview ? 'Back to review' : 'Previous'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isStepValid(wizardIndex)) {
                          setNextAttempted(true);
                          return;
                        }
                        void goNext();
                      }}
                      disabled={busy}
                      className={cn(onbWizardNextBtn, 'bg-[color:var(--onb-blue)] text-white')}
                    >
                      {returnToFinalReview
                        ? 'Save and return to review'
                        : logicalIndex === 0
                          ? 'Analyze & continue'
                          : wizardIndex === activeContentCount - 1
                            ? 'Review'
                            : 'Next'}
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setWizardIndexResolved(activeContentCount - 1)}
                    className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-[14px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s4)_50%)] sm:w-auto sm:min-w-[120px]"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                    Edit answers
                  </button>
                  <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:items-end">
                    {!canSubmit && !busy && submitDisabledHint ? (
                      <p className="text-[11px] leading-snug text-[color:var(--t3)] sm:text-right" role="status">
                        {submitDisabledHint}
                      </p>
                    ) : null}
                    <button
                      type="submit"
                      disabled={busy || !canSubmit}
                      title={!canSubmit && !busy && submitDisabledHint ? submitDisabledHint : submitButtonLabel}
                      className={cn(
                        'inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-6 text-[14px] font-semibold shadow-none transition-all duration-150 sm:min-w-[240px]',
                        'bg-[color:var(--color-primary)] text-[color:var(--color-primary-text)] hover:opacity-90 active:scale-[0.99]',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-primary)]/45',
                        'disabled:pointer-events-none disabled:opacity-40',
                      )}
                    >
                      {busy ? (
                        <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Working…</>
                      ) : (
                        <>{submitButtonLabel}<ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );

}

export function CompanyDnaCreateScreen(props: CompanyDnaCreateScreenProps) {
  const {
    organizationName,
    onOrganizationNameChange,
    industryOptions,
    verticalId,
    onVerticalChange,
    customVertical,
    onCustomVerticalChange,
    showAddIndustry,
    onShowAddIndustry,
    teamSizeSeg,
    onTeamSizeSeg,
    teamSizeCustom,
    onTeamSizeCustom,
    whatSelling,
    onWhatSellingChange,
    primaryUrl,
    onPrimaryUrlChange,
    linkedUrls,
    urlDraft,
    onUrlDraftChange,
    onAddLinkedUrl,
    onRemoveLinkedUrl,
    docFiles,
    docUploadError,
    fileInputRef,
    onAddDocFiles,
    onRemoveDocFile,
    extraNotes,
    onExtraNotesChange,
    busy,
    canSubmit,
    onSubmit,
    layout = 'page',
    websiteRequired = true,
    submitButtonLabel = 'Refresh profile',
    stepperActiveIndex = 1,
    hideTeamSize = false,
    industrySuggestTag = null,
  } = props;

  const embedded = layout === 'embedded';

  const [knowledgeModalOpen, setKnowledgeModalOpen] = useState(false);

  if (embedded) {
    return <EmbeddedTeamCreateView {...props} />;
  }

  return (
    <div className="relative min-h-full overflow-y-auto bg-[color:var(--bg)] text-[color:var(--t1)]">
      <div className="pointer-events-none fixed bottom-6 right-4 z-20 flex max-w-[min(100vw-2rem,280px)] items-center gap-3 sm:bottom-8 sm:right-8">
        <DnaAnalysisOrb />
        <span className="pointer-events-none text-sm font-light leading-snug text-[color:var(--color-primary)]">
          Refresh Profile
        </span>
      </div>

      <div className="fixed left-0 right-0 top-0 z-30 flex justify-center border-b border-[color:var(--line)] bg-[color:var(--bg)]/95 py-3 backdrop-blur-md supports-[backdrop-filter]:bg-[color:var(--bg)]/80">
        <DnaThreeDotStepper activeIndex={stepperActiveIndex} />
      </div>

      <div className="mx-auto flex w-full max-w-[920px] flex-col px-4 pb-32 pt-16 sm:px-6 sm:pb-28 sm:pt-20">
        <div className="mb-8 flex flex-col gap-3 sm:mb-10">
          <Link href="/" className="w-fit" aria-label="SalesNest home">
            <SalesNestLogo className="h-8 w-auto max-w-[180px] sm:h-9" />
          </Link>
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-1 text-xs font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Back
          </Link>
        </div>

        <div className="mx-auto w-full max-w-[720px] text-center">
          <h1 className="text-2xl font-medium tracking-tight text-black dark:text-[color:var(--t1)] sm:text-[1.75rem] sm:leading-snug">
            Create Company DNA
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[color:var(--t2)] sm:text-base">
            Set up your core profile and knowledge sources. You can refine everything later in your workspace.
          </p>
        </div>

        <div className="mx-auto mt-10 w-full max-w-[720px] space-y-8">
          <section
            className="rounded-2xl border border-solid border-[color:var(--line)] bg-[color:var(--s1)] p-5 sm:p-8"
            style={{ borderWidth: '1px' }}
          >
            <h2 className="text-sm font-medium text-black dark:text-[color:var(--t1)]">Profile setup</h2>
            <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
              Basic info we use to seed training, Hatch, and your DNA workspace.
            </p>

            <div className="mt-6 space-y-6">
              <FloatingCompanyNameField
                id="dna-org-float"
                value={organizationName}
                onChange={onOrganizationNameChange}
              />
              <IndustryPillPicker
                options={industryOptions}
                value={verticalId}
                onChange={onVerticalChange}
                customVertical={customVertical}
                onCustomVerticalChange={onCustomVerticalChange}
                showCustom={showAddIndustry}
                suggestTag={industrySuggestTag}
                onRequestOtherBranch={() => {
                  if (verticalId !== 'other') onVerticalChange('other');
                  onShowAddIndustry();
                }}
              />
            </div>

            <div className="mt-8 border-t border-solid border-[color:var(--line)] pt-8" style={{ borderWidth: '1px' }}>
              <Label htmlFor="dna-primary-site" className="text-xs font-medium text-[color:var(--t2)]">
                Website{' '}
                <span className="text-[color:var(--t3)]">{websiteRequired ? '(required)' : '(optional)'}</span>
              </Label>
              <Input
                id="dna-primary-site"
                inputMode="url"
                autoComplete="url"
                placeholder="https://"
                value={primaryUrl}
                onChange={(e) => onPrimaryUrlChange(e.target.value)}
                className="mt-2 h-11 rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)]"
              />
              <p className="mt-2 text-xs leading-relaxed text-[color:var(--t2)]">We&apos;ll use this in your company profile.</p>
            </div>

            {!hideTeamSize ? (
              <div className="mt-8 grid gap-6 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-[color:var(--t2)]">Team size</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {TEAM_SIZE_PRESETS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          onTeamSizeSeg(o.id);
                          onTeamSizeCustom('');
                        }}
                        className={chipSize(teamSizeSeg === o.id)}
                      >
                        {o.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => onTeamSizeSeg(TEAM_SIZE_PRESET_CUSTOM_ID)}
                      className={chipSize(teamSizeSeg === TEAM_SIZE_PRESET_CUSTOM_ID)}
                    >
                      Custom
                    </button>
                  </div>
                  {teamSizeSeg === TEAM_SIZE_PRESET_CUSTOM_ID ? (
                    <Input
                      inputMode="numeric"
                      min={1}
                      placeholder="Number of people"
                      value={teamSizeCustom}
                      onChange={(e) => onTeamSizeCustom(e.target.value.replace(/\D/g, ''))}
                      className="mt-3 h-10 max-w-xs rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] text-sm focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)]"
                    />
                  ) : null}
                </div>
                <div>
                  <Label htmlFor="dna-what-sell" className="text-xs font-medium text-[color:var(--t2)]">
                    What you sell
                  </Label>
                  <Input
                    id="dna-what-sell"
                    value={whatSelling}
                    onChange={(e) => onWhatSellingChange(e.target.value)}
                    placeholder="One line is enough"
                    className="mt-2 min-h-[44px] rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] py-2.5 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)]"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-8 border-t border-solid border-[color:var(--line)] pt-8" style={{ borderWidth: '1px' }}>
                <Label htmlFor="dna-what-sell-solo" className="text-xs font-medium text-[color:var(--t2)]">
                  What you sell
                </Label>
                <Input
                  id="dna-what-sell-solo"
                  value={whatSelling}
                  onChange={(e) => onWhatSellingChange(e.target.value)}
                  placeholder="One line is enough"
                  className="mt-2 min-h-[44px] rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] py-2.5 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)]"
                />
              </div>
            )}
          </section>

          <section
            className="rounded-2xl border border-solid border-[color:var(--line)] bg-[color:var(--s1)] p-5 sm:p-8"
            style={{ borderWidth: '1px' }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              onChange={(e) => {
                onAddDocFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <h2 className="text-sm font-medium text-black dark:text-[color:var(--t1)]">Sources</h2>
            <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">
              Optional PDFs, extra URLs, and a short note — opens in the same focused panel style as library import.
            </p>

            <div className="mt-6 rounded-xl border border-solid border-[color:var(--line)] bg-[color:var(--s2)]/50 p-4" style={{ borderWidth: '1px' }}>
              <div className="flex flex-wrap gap-2 text-xs text-[color:var(--t2)]">
                {docFiles.length > 0 ? (
                  <span className="rounded-md bg-[color:var(--s3)] px-2.5 py-1 font-medium text-[color:var(--t1)]">
                    {docFiles.length} file{docFiles.length === 1 ? '' : 's'}
                  </span>
                ) : null}
                {linkedUrls.length > 0 ? (
                  <span className="rounded-md bg-[color:var(--s3)] px-2.5 py-1 font-medium text-[color:var(--t1)]">
                    {linkedUrls.length} extra URL{linkedUrls.length === 1 ? '' : 's'}
                  </span>
                ) : null}
                {extraNotes.trim() ? (
                  <span className="rounded-md border border-[color:var(--line2)] px-2.5 py-1 text-[color:var(--t1)]">Note saved</span>
                ) : null}
                {docFiles.length === 0 && linkedUrls.length === 0 && !extraNotes.trim() ? (
                  <span className="text-[color:var(--t3)]">Nothing added yet — you can skip this step.</span>
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                className="mt-4 h-10 w-full rounded-lg border border-solid border-[color:var(--line2)] bg-[color:var(--s2)] text-sm font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                onClick={() => setKnowledgeModalOpen(true)}
              >
                Manage sources
              </Button>
            </div>
          </section>

          <DnaCreateKnowledgeModal
            open={knowledgeModalOpen}
            onOpenChange={setKnowledgeModalOpen}
            docFiles={docFiles}
            docUploadError={docUploadError}
            fileInputRef={fileInputRef}
            onAddDocFiles={onAddDocFiles}
            onRemoveDocFile={onRemoveDocFile}
            linkedUrls={linkedUrls}
            urlDraft={urlDraft}
            onUrlDraftChange={onUrlDraftChange}
            onAddLinkedUrl={onAddLinkedUrl}
            onRemoveLinkedUrl={onRemoveLinkedUrl}
            extraNotes={extraNotes}
            onExtraNotesChange={onExtraNotesChange}
          />

          <button
            type="button"
            disabled={busy || !canSubmit}
            onClick={() => onSubmit()}
            className={cn(
              'h-12 w-full max-w-[720px] self-center rounded-xl text-sm font-semibold uppercase tracking-wide text-[color:var(--color-primary-text)] transition-[transform,opacity] duration-150',
              'bg-[color:var(--color-primary)] hover:opacity-90 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-35',
            )}
          >
            {busy ? (
              <>
                <Loader2 className="mr-2 inline h-4 w-4 animate-spin align-middle" aria-hidden />
                Working…
              </>
            ) : (
              submitButtonLabel
            )}
          </button>

          <p className="text-center text-xs text-[color:var(--t3)]">
            Already have an account?{' '}
            <Link
              href="/auth/login"
              className="text-[color:var(--t2)] underline-offset-4 transition-colors hover:text-[color:var(--t1)] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
