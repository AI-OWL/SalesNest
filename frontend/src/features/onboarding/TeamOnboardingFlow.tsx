'use client';

/**
 * Team workspace onboarding — Company identity → What you sell → CRM / doc enrichment.
 * Requires a signed-in non-anonymous user; anonymous users are sent to login with return URL.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { useCRMStore } from '@/store/crmStore';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import {
  completeTeamOnboarding,
  saveTeamOnboardingDraft,
  selectOnboardingPath,
  teamCompleteRedirectPath,
  withCompanyDnaReadyQuery,
  type TeamOnboardingFlowProgress,
} from '@/lib/onboardingComplete';
import {
  getTeamOnboardingDraft,
  isRecord,
  parseFlowProgress,
  pricingModelFromDraft,
  shouldOfferTeamResume,
  COMPANY_WIZARD_SCHEMA_VERSION,
} from '@/lib/teamOnboardingPersistence';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';
import { industrySelectionToRawLabel } from '@/app/onboarding/components/IndustryVerticalPicker';
import { fetchOnboardingCoachHints } from '@/features/onboarding/fetchCoachHints';
import { CompanyDnaCreateScreen, hasCompanySourcesInput } from '@/features/onboarding/company-dna-create/CompanyDnaCreateScreen';
import { takePendingOnboardingEntryDocs } from '@/features/onboarding/onboardingEntryDocs';
import { analyzeOnboardingSources as runOnboardingSourceAnalysis } from '@/features/onboarding/analyzeOnboardingSources';
import type { OnboardingAnalyzeSourcesResult } from '@/features/onboarding/onboardingSourcesApi';
import { isValidCompanyWebsiteUrl } from '@/features/onboarding/company-dna-create/dnaCreateUrl';
import { inferCanonicalIndustryIdFromPayload } from '@/features/onboarding/localCoachHints';
import { clearReturnToForOAuthState } from '@/lib/crmOAuthReturnTo';
import { onbPrimaryCta, onbSecondaryCta } from '@/app/onboarding/onboardingBlockTheme';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import {
  formatOnboardingStepLabel,
  ONBOARDING_FLOW_TOTAL_STEPS,
  ONBOARDING_TEAM_ENTRY_STEP,
  TEAM_ONBOARDING_BLOCK_TITLES,
  teamFlowStepToBlockIndex,
} from '@/lib/onboardingFlowMeta';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { TeamSalesTeamStructureStep } from '@/features/onboarding/TeamSalesTeamStructureStep';
import { TeamSalesProcessStep } from '@/features/onboarding/TeamSalesProcessStep';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { prefetchOnboardingSuggestions } from '@/features/onboarding/onboardingSuggestionCache';
import { usePrefetchOnboardingSuggestions } from '@/features/onboarding/usePrefetchOnboardingSuggestions';
import { useAutoApplyOnboardingSuggestions } from '@/features/onboarding/useAutoApplyOnboardingSuggestions';
import {
  TEAM_SIZE_PRESET_CUSTOM_ID,
  presetOrCustomFromStoredTeamSize,
  resolveTeamSizeFromPickerState,
} from '@/lib/onboardingTeamSize';
import type { CRMProvider } from '@/types';

import { TeamWhatYouSellStep } from '@/features/onboarding/TeamWhatYouSellStep';
import {
  formatBuyerNuance,
  formatCultureFoundation,
  formatDealEconomicsFromParts,
  formatIcpAndBuyer,
  formatTopPerformerWithMetrics,
  formatWinLossStory,
  pitchFromCoreOffer,
} from '@/features/onboarding/teamOnboardingCondensedFields';
import { TeamIcpStep } from '@/features/onboarding/TeamIcpStep';
import {
  formatPrimaryBuyerPersona,
  objectionsStepValid,
  parsePrimaryBuyerPersona,
  primaryBuyerStepValid,
} from '@/features/onboarding/teamIcpFieldHelpers';
import type { PricingModelValue } from '@/features/onboarding/TeamWhatYouSellStep';
import { TeamGreatLooksStep } from '@/features/onboarding/TeamGreatLooksStep';
import { TeamOnboardingIntegrationsStep } from '@/features/onboarding/TeamOnboardingIntegrationsStep';
import {
  TeamCultureStep,
  COMMUNICATION_STYLE_OPTIONS,
  parseVoiceStylesFromDraft,
  buildVoiceStylePersistence,
  formatVoiceReviewDisplay,
} from '@/features/onboarding/TeamCultureStep';
import { TeamOnboardingFinalReview, type ReviewSection } from '@/features/onboarding/TeamOnboardingFinalReview';
import {
  TEAM_FINAL_REVIEW_STEP,
  handleReviewEditGoForward,
  handleReviewEditGoPrev,
  reviewEditBackLabel,
  reviewEditForwardLabel,
} from '@/features/onboarding/teamOnboardingReviewEditNav';
import { wordsOverLimit } from '@/features/onboarding/onbWordLimit';
import { ProgressLoadingState, useSimulatedProgress } from '@/components/ui/progress-loading-state';

const PERSONAL_EMAIL_DOMAINS = new Set(
  [
    'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'hotmail.com',
    'outlook.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com',
    'aol.com', 'protonmail.com', 'proton.me', 'pm.me', 'gmx.com', 'gmx.net',
    'zoho.com', 'yandex.com', 'fastmail.com', 'hey.com', 'tutanota.com', 'mail.com',
  ].map((d) => d.toLowerCase()),
);

function extractDomainFromEmail(email: string): string | null {
  const t = email.trim();
  const at = t.indexOf('@');
  if (at < 0) return null;
  const d = t.slice(at + 1).trim().toLowerCase();
  if (!d || d.includes(' ')) return null;
  return d;
}

function isPersonalDomain(domain: string): boolean {
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return true;
  if (domain.endsWith('.edu')) return true;
  return false;
}

function titleCaseWords(s: string): string {
  return s.split(/[-\s_]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function companyGuessFromDomain(domain: string): string {
  const base = domain.split('.')[0] || domain;
  return titleCaseWords(base) || 'Your company';
}

const DOMAIN_INDUSTRY_HINT: Record<string, string> = {
  'aiowl.org': 'b2b saas software ai sales coaching gtm enablement',
  'stripe.com': 'fintech payments b2b software platform',
  'hubspot.com': 'b2b saas crm software marketing',
  'salesforce.com': 'b2b saas crm cloud software',
};

function serializeAnalyzeForDraft(data: OnboardingAnalyzeSourcesResult): Record<string, unknown> {
  return {
    industry: data.industry,
    company_description: data.company_description,
    icp_description: data.icp_description,
    prospect_roles: data.prospect_roles,
    core_value_proposition: data.core_value_proposition,
    website_scraped: data.website_scraped,
    common_objections: data.common_objections,
    analyst_snapshot: data.analyst_snapshot,
    competitive_context: data.competitive_context,
  };
}

function whatYouSellBlockToNarrative(b: Record<string, unknown>): string {
  const core = String(b.core_product_service ?? '').trim();
  const pitch =
    String(b.one_line_pitch ?? '').trim() || (core ? pitchFromCoreOffer(core) : '');
  const feats = String(b.key_features_or_differentiators ?? '').trim();
  const comp = String(b.top_competitors ?? '').trim();
  const deal =
    String(b.deal_economics ?? '').trim() ||
    formatDealEconomicsFromParts({
      pricingModel: (b.pricing_model as PricingModelValue) || '',
      pricingModelCustom: String(b.pricing_model_custom ?? ''),
      acvRange: String(b.acv_deal_size ?? ''),
      salesCycle: String(b.sales_cycle_length ?? ''),
    });
  const lines = [
    pitch && `One-line pitch: ${pitch}`,
    core && `Core product / service:\n${core}`,
    feats && `Key features / differentiators:\n${feats}`,
    comp && `Top competitors:\n${comp}`,
    deal && `Deal economics:\n${deal}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

function icpBlockToNarrative(b: Record<string, unknown>): string {
  const icp = String(b.ideal_customer_profile ?? '').trim();
  const { role, cares } = parsePrimaryBuyerPersona(
    String(b.primary_buyer_persona ?? ''),
    typeof b.primary_buyer_role === 'string' ? b.primary_buyer_role : undefined,
    typeof b.primary_buyer_first_call_priorities === 'string'
      ? b.primary_buyer_first_call_priorities
      : undefined,
  );
  const primary = formatPrimaryBuyerPersona(role, cares) || String(b.primary_buyer_persona ?? '').trim();
  const secondary = String(b.secondary_personas ?? '').trim();
  const pains = String(b.pain_points ?? '').trim();
  const objections = String(b.common_objections ?? '').trim();
  const triggers = String(b.trigger_events ?? '').trim();
  const lines = [
    icp && `ICP:\n${icp}`,
    primary && `Primary buyer:\n${primary}`,
    secondary && `Secondary personas:\n${secondary}`,
    pains && `Pain points:\n${pains}`,
    objections && `Common objections:\n${objections}`,
    triggers && `Trigger events:\n${triggers}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

/** Non-empty fields only — used on complete-team so pricing/competitors/objections always persist when captured. */
function compactWhatYouSellBlockForPayload(input: {
  coreProduct: string;
  keyFeatures: string;
  dealEconomics: string;
  competitors: string;
  pricingModel?: PricingModelValue | '';
  pricingModelCustom?: string;
  acvRange?: string;
  salesCycle?: string;
}): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  const t = (s: string) => s.trim();
  const core = t(input.coreProduct);
  if (core) {
    out.core_product_service = core;
    out.one_line_pitch = pitchFromCoreOffer(core);
  }
  if (t(input.keyFeatures)) out.key_features_or_differentiators = t(input.keyFeatures);
  if (t(input.competitors)) out.top_competitors = t(input.competitors);
  if (t(input.dealEconomics)) out.deal_economics = t(input.dealEconomics);
  if (input.pricingModel) {
    out.pricing_model = input.pricingModel;
    if (input.pricingModel === 'other' && t(input.pricingModelCustom ?? '')) {
      out.pricing_model_custom = t(input.pricingModelCustom ?? '');
    }
  }
  if (t(input.acvRange ?? '')) out.acv_deal_size = t(input.acvRange ?? '');
  if (t(input.salesCycle ?? '')) out.sales_cycle_length = t(input.salesCycle ?? '');
  return Object.keys(out).length ? out : undefined;
}

function compactIcpBlockForPayload(input: {
  summary: string;
  buyerRole: string;
  buyerCares: string;
  secondary: string;
  pains: string;
  objections: string;
  triggers: string;
}): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  const t = (s: string) => s.trim();
  if (t(input.summary)) out.ideal_customer_profile = t(input.summary);
  const role = t(input.buyerRole);
  const cares = t(input.buyerCares);
  if (role || cares) {
    out.primary_buyer_role = role;
    out.primary_buyer_first_call_priorities = cares;
    out.primary_buyer_persona = formatPrimaryBuyerPersona(role, cares);
  }
  if (t(input.secondary)) out.secondary_personas = t(input.secondary);
  if (t(input.pains)) out.pain_points = t(input.pains);
  if (t(input.objections)) out.common_objections = t(input.objections);
  if (t(input.triggers)) out.trigger_events = t(input.triggers);
  return Object.keys(out).length ? out : undefined;
}

function greatLooksBlockToNarrative(b: Record<string, unknown>): string {
  const a = String(b.top_performer_description ?? '').trim();
  const m = String(b.key_metrics ?? '').trim();
  const f = String(b.new_hire_failure_reasons ?? '').trim();
  const w = String(b.win_story_example ?? '').trim();
  const l = String(b.loss_story_example ?? '').trim();
  const lines = [
    a && `Top performers:\n${a}`,
    m && `Key metrics:\n${m}`,
    f && `Ramp / failure modes:\n${f}`,
    w && `Win story:\n${w}`,
    l && `Loss story:\n${l}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

function cultureBlockToNarrative(b: Record<string, unknown>): string {
  const custom = String(b.communication_style_custom ?? '').trim();
  const rawStyles = Array.isArray(b.communication_styles)
    ? b.communication_styles.filter((x): x is string => typeof x === 'string')
    : [];
  const legacyStyle = String(b.communication_style ?? '').trim();
  let styleBody = '';
  if (rawStyles.length > 0) {
    const labels = rawStyles.map(
      (id) => COMMUNICATION_STYLE_OPTIONS.find((o) => o.id === id)?.label ?? id,
    );
    styleBody = labels.join(', ');
    if (custom) styleBody += `\n\nNotes: ${custom}`;
  } else if (legacyStyle) {
    styleBody = legacyStyle;
    if (custom && !legacyStyle.includes(custom)) styleBody += `\n\nNotes: ${custom}`;
  } else if (custom) {
    styleBody = custom;
  }
  const v = String(b.core_values ?? '').trim();
  const d = String(b.day_one_pride ?? '').trim();
  const o = String(b.off_limits ?? '').trim();
  const lines = [
    styleBody && `Communication style:\n${styleBody}`,
    v && `Core values:\n${v}`,
    d && `Day-one pride:\n${d}`,
    o && `Off-limits:\n${o}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

function withUrlHost(url: string): string {
  const t = url.trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}

function buildIndustryContextLabel(orgName: string, workDomain: string | null, teamWebsite: string): string {
  const parts: string[] = [];
  if (orgName.trim()) parts.push(orgName.trim());
  const dom = (workDomain || '').toLowerCase();
  if (dom) parts.push(DOMAIN_INDUSTRY_HINT[dom] || dom.split('.').filter((s) => s && s !== 'www').join(' '));
  const w = withUrlHost(teamWebsite);
  if (w) {
    try {
      const host = new URL(w).hostname.replace(/^www\./, '').toLowerCase();
      if (host) parts.push(DOMAIN_INDUSTRY_HINT[host] || host.split('.').filter((s) => s && s !== 'www').join(' '));
    } catch { /* ignore */ }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

const INDUSTRY_PILL_OPTIONS: { id: string; label: string }[] = [
  ...INDUSTRY_CONTEXTS.map((c) => ({ id: c.id, label: c.label })),
  { id: 'other', label: 'Other — describe' },
];

function useDebouncedValue<T>(value: T, delay: number): T {
  const [d, setD] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setD(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return d;
}

const shell = 'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const contentWrapScroll =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col items-center justify-start overflow-y-auto overflow-x-hidden px-4 py-6 pt-12 sm:px-6 sm:pt-14';
/** Step 0: embedded DNA create fills viewport — parent must not scroll. */
const contentWrapFixed =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col items-stretch justify-start overflow-hidden overflow-x-hidden px-3 py-3 pt-10 sm:px-5 sm:pt-11';
const stepAnim = 'animate-in fade-in slide-in-from-bottom-1 duration-300';

function StepProgress({ step }: { step: number }) {
  const flowStep = ONBOARDING_TEAM_ENTRY_STEP + step;
  const blockIndex = teamFlowStepToBlockIndex(step);
  const pct = (flowStep / ONBOARDING_FLOW_TOTAL_STEPS) * 100;
  const stepLabel = formatOnboardingStepLabel(flowStep, blockIndex);
  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-[3] h-0.5 bg-[color:var(--onb-blue-soft)]">
        <div
          className="h-full bg-[color:var(--onb-blue)] shadow-[0_0_10px_rgba(59,130,246,0.28)] transition-all duration-500"
          style={{ width: `${pct}%` }}
          aria-hidden
        />
      </div>
      <div className="fixed left-0 right-0 top-1 z-[2] flex flex-col items-center gap-1 px-4 pl-[5.5rem] pr-[5.5rem] sm:top-1.5 sm:pl-28 sm:pr-28">
        <p className="max-w-[min(100%,520px)] text-center text-[11px] font-medium leading-snug tracking-tight text-[color:var(--t2)]">
          {stepLabel}
        </p>
        <div className="flex max-w-[min(100%,280px)] flex-wrap justify-center gap-1 sm:gap-1.5">
          {Array.from({ length: ONBOARDING_FLOW_TOTAL_STEPS }, (_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 w-1.5 rounded-full border transition-all sm:h-2 sm:w-2',
                i === flowStep - 1
                  ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue)] shadow-[0_0_6px_rgba(59,130,246,0.45)]'
                  : 'border-[color:var(--line)] bg-transparent opacity-55',
              )}
              aria-hidden
            />
          ))}
        </div>
      </div>
    </>
  );
}

export function TeamOnboardingFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, getToken, initialize, initialized, profile, fetchProfile } = useAuthStore();
  const { startOAuthFlow, completeOAuthFlow, fetchConnections } = useCRMStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const {
    setPath, setOrganizationName, setTeamCompanyWebsite, setIndustry, setWhatSelling,
    setTeamSize, setLeadAcquisitionMethods, setConnectionMethod, setTeamComparisonEnabled,
    setHatchEnabled, organizationName, teamCompanyWebsite,
  } = useOnboardingStore();

  const [step, setStep] = useState(0);
  /** When true, block wizards save and return to final review instead of advancing the linear flow. */
  const [returnToFinalReview, setReturnToFinalReview] = useState(false);
  /** Embedded company DNA wizard + block 2/3 wizards — persisted in team_onboarding_draft.flow_progress */
  const [companyWizardIndex, setCompanyWizardIndex] = useState(0);
  const [sellWizardIndex, setSellWizardIndex] = useState(0);
  const [icpWizardIndex, setIcpWizardIndex] = useState(0);
  const [draftSyncVersion, setDraftSyncVersion] = useState(0);
  /** checking: profile gate; prompt: show resume card; ready: main flow + autosave */
  const [teamResumeUi, setTeamResumeUi] = useState<'checking' | 'prompt' | 'ready'>('checking');
  /** After “Continue setup”, blocks the resume gate from re-opening on every fetchProfile() (autosave). */
  const teamResumeDismissedRef = useRef(false);
  /** Ensures one-shot draft hydration on reload after dismiss (sessionStorage persists; React refs do not). */
  const teamDraftHydrateRanRef = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [finishingTeamSetup, setFinishingTeamSetup] = useState(false);

  const [teamFlowReady, setTeamFlowReady] = useState(false);
  /** Last user email we applied domain priming for (re-prime if email changes). */
  const workspacePrimedForEmailRef = useRef<string | null>(null);

  const [verticalId, setVerticalId] = useState<string>('');
  const [customVertical, setCustomVertical] = useState('');
  const [industryInferBusy, setIndustryInferBusy] = useState(false);
  const [industrySuggestTag, setIndustrySuggestTag] = useState<'ai' | 'heuristic' | null>(null);
  const industryInferGen = useRef(0);
  const [industryTouched, setIndustryTouched] = useState(false);
  const industryTouchedRef = useRef(false);

  useEffect(() => { industryTouchedRef.current = industryTouched; }, [industryTouched]);

  const [domainHelpPill, setDomainHelpPill] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [workDomain, setWorkDomain] = useState<string | null>(null);
  const [isPersonal, setIsPersonal] = useState(true);

  const [teamSizeSeg, setTeamSizeSeg] = useState<string>('');
  const [teamSizeCustom, setTeamSizeCustom] = useState('');
  const teamSizeHydrated = useRef(false);
  const [whatSellingLocal, setWhatSellingLocal] = useState('');

  const debouncedOrg = useDebouncedValue(organizationName, 400);
  const debouncedWeb = useDebouncedValue(teamCompanyWebsite, 400);

  const [crmTouched, setCrmTouched] = useState(false);
  const [docTouched, setDocTouched] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [crmOAuthBusy, setCrmOAuthBusy] = useState(false);
  const teamSourcesFileRef = useRef<HTMLInputElement | null>(null);
  const completeTeamInFlightRef = useRef(false);
  const teamCompleteApiSucceededRef = useRef(false);

  const [showAddIndustry, setShowAddIndustry] = useState(false);
  const [teamLinkedUrls, setTeamLinkedUrls] = useState<string[]>([]);
  const [teamUrlDraft, setTeamUrlDraft] = useState('');
  const [teamExtraNotes, setTeamExtraNotes] = useState('');
  const [teamSourceDocs, setTeamSourceDocs] = useState<{ id: string; file: File }[]>([]);
  const [teamSourceDocError, setTeamSourceDocError] = useState<string | null>(null);
  const [industrySubvertical, setIndustrySubvertical] = useState('');
  const [companyStage, setCompanyStage] = useState('');
  const [companyStageOther, setCompanyStageOther] = useState('');
  const [geography, setGeography] = useState('');
  const [headcountTotal, setHeadcountTotal] = useState('');
  const [onboardingTeamCount, setOnboardingTeamCount] = useState('');
  const [teamStep0ProfileBusy, setTeamStep0ProfileBusy] = useState(false);

  useEffect(() => {
    const ts = useOnboardingStore.getState().teamSize;
    if (ts != null && !onboardingTeamCount.trim()) {
      setOnboardingTeamCount(String(ts));
    }
  }, [onboardingTeamCount]);

  const entrySourcesCompleted = useOnboardingStore((s) => s.entrySourcesCompleted);
  const storeTeamSize = useOnboardingStore((s) => s.teamSize);
  const workspaceTeamSizeLabel = useMemo(() => {
    if (storeTeamSize != null) return `${storeTeamSize} people`;
    const n = onboardingTeamCount.trim();
    return n ? `${n} people` : '';
  }, [storeTeamSize, onboardingTeamCount]);

  const [sellCoreProduct, setSellCoreProduct] = useState('');
  const [sellKeyFeatures, setSellKeyFeatures] = useState('');
  const [sellPricingModel, setSellPricingModel] = useState<PricingModelValue | ''>('');
  const [sellPricingModelCustom, setSellPricingModelCustom] = useState('');
  const [sellAcvRange, setSellAcvRange] = useState('');
  const [sellSalesCycle, setSellSalesCycle] = useState('');
  const [sellCompetitors, setSellCompetitors] = useState('');
  const [sellDealEconomics, setSellDealEconomics] = useState('');
  const [block2Busy, setBlock2Busy] = useState(false);

  const handleSellCoreProductChange = useCallback((v: string) => {
    setSellCoreProduct(v);
    const pitch = pitchFromCoreOffer(v);
    if (pitch) {
      setWhatSellingLocal(pitch);
      setWhatSelling(pitch);
    }
  }, [setWhatSelling]);

  const [icpSummary, setIcpSummary] = useState('');
  const [icpPrimaryBuyerRole, setIcpPrimaryBuyerRole] = useState('');
  const [icpPrimaryBuyerCares, setIcpPrimaryBuyerCares] = useState('');
  const [icpSecondaryPersonas, setIcpSecondaryPersonas] = useState('');
  const [icpPainPoints, setIcpPainPoints] = useState('');
  const [icpObjections, setIcpObjections] = useState('');
  const [icpTriggerEvents, setIcpTriggerEvents] = useState('');
  const [block3Busy, setBlock3Busy] = useState(false);

  const [greatTopPerformer, setGreatTopPerformer] = useState('');
  const [greatKeyMetrics, setGreatKeyMetrics] = useState('');
  const [greatNewHireFailure, setGreatNewHireFailure] = useState('');
  const [greatWinStory, setGreatWinStory] = useState('');
  const [greatLossStory, setGreatLossStory] = useState('');
  const [greatWizardIndex, setGreatWizardIndex] = useState(0);
  const [block4Busy, setBlock4Busy] = useState(false);

  const [cultureVoiceStyleIds, setCultureVoiceStyleIds] = useState<string[]>([]);
  const [cultureVoiceStyleCustom, setCultureVoiceStyleCustom] = useState('');
  const [cultureCoreValues, setCultureCoreValues] = useState('');
  const [cultureDayOnePride, setCultureDayOnePride] = useState('');
  const [cultureOffLimits, setCultureOffLimits] = useState('');
  const [cultureWizardIndex, setCultureWizardIndex] = useState(0);
  const [block5Busy, setBlock5Busy] = useState(false);
  const [salesTeamStructure, setSalesTeamStructure] = useState('');
  const [teamStructureWizardIndex, setTeamStructureWizardIndex] = useState(0);
  const [blockTeamBusy, setBlockTeamBusy] = useState(false);
  const [processSalesMotion, setProcessSalesMotion] = useState('');
  const [processScriptsClosing, setProcessScriptsClosing] = useState('');
  const [processWizardIndex, setProcessWizardIndex] = useState(0);
  const [blockProcessBusy, setBlockProcessBusy] = useState(false);
  const [draftEnrichment, setDraftEnrichment] = useState<Record<string, unknown> | null>(null);

  const [finalReviewAddenda, setFinalReviewAddenda] = useState<string[]>(() => Array(9).fill(''));

  // ─── FIX: Read URL params client-side after hydration ──────────────────────
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isCallback = params.get('callback') === 'true' && params.get('provider') === 'hubspot';
    const isCrmReturn = params.get('crm') === '1';
    if (isCallback || isCrmReturn) {
      console.log('[onboarding/team] mount useEffect: detected callback/crm param — integrations step');
      setStep(7);
      setCrmTouched(true);
    }
  }, []);

  // ─── Backup: CRM touch hint (step position is server-authoritative via draft.flow_progress) ──
  useEffect(() => {
    try {
      const crmS = sessionStorage.getItem('sn_onboarding_crm_touched');
      if (crmS === 'true') setCrmTouched(true);
      sessionStorage.removeItem('sn_onboarding_step');
      sessionStorage.removeItem('sn_onboarding_crm_touched');
    } catch {
      /* ignore */
    }
  }, []);

  // ─── Always sync enrichment + entry patch fields from persisted store ─
  useEffect(() => {
    if (!teamFlowReady || teamResumeUi !== 'ready') return;
    const st = useOnboardingStore.getState();
    const enrich = st.onboardingEnrichment;
    if (enrich && typeof enrich === 'object' && Object.keys(enrich).length > 0) {
      setDraftEnrichment(enrich);
      if (isRecord(enrich.ai_analysis)) setIndustrySuggestTag('ai');
    }
    if (st.entryCustomVertical.trim()) {
      setCustomVertical((prev) => (prev.trim() ? prev : st.entryCustomVertical));
    }
    if (st.entryIndustrySubvertical.trim()) {
      setIndustrySubvertical((prev) => (prev.trim() ? prev : st.entryIndustrySubvertical));
    }
    if (st.entryVerticalId) {
      setVerticalId((prev) => (prev ? prev : st.entryVerticalId));
    }
    if (st.organizationName.trim()) {
      const org = useOnboardingStore.getState().organizationName;
      if (!org.trim()) setOrganizationName(st.organizationName);
    }
    if (st.whatSelling.trim()) {
      const cur = useOnboardingStore.getState().whatSelling;
      if (!cur.trim()) setWhatSelling(st.whatSelling);
      setWhatSellingLocal((prev) => (prev.trim() ? prev : st.whatSelling));
    }
  }, [teamFlowReady, teamResumeUi, setOrganizationName, setWhatSelling]);

  // ─── Hydrate company sources analyzed on `/onboarding` entry (skip duplicate sources step) ─
  useEffect(() => {
    if (!teamFlowReady || teamResumeUi !== 'ready') return;
    const st = useOnboardingStore.getState();
    if (!st.entrySourcesCompleted) return;

    let handoffAlreadyApplied = false;
    try {
      handoffAlreadyApplied = sessionStorage.getItem('sn_entry_handoff_applied') === '1';
    } catch {
      /* ignore */
    }

    const site = st.teamCompanyWebsite.trim();
    const pendingDocs = takePendingOnboardingEntryDocs();
    if (!handoffAlreadyApplied) {
      try {
        sessionStorage.setItem('sn_entry_handoff_applied', '1');
      } catch {
        /* ignore */
      }
      if (site) {
        setTeamCompanyWebsite(site);
      }
      if (st.teamLinkedUrls.length > 0) {
        setTeamLinkedUrls([...st.teamLinkedUrls]);
      }
      if (st.teamExtraNotes.trim()) {
        setTeamExtraNotes(st.teamExtraNotes);
      }
      if (pendingDocs.length > 0) {
        setTeamSourceDocs(pendingDocs);
      }
      if (st.organizationName.trim()) {
        setOrganizationName(st.organizationName);
      }
      if (st.whatSelling.trim()) {
        setWhatSelling(st.whatSelling);
        setWhatSellingLocal(st.whatSelling);
      }
      if (st.entryVerticalId) {
        setVerticalId(st.entryVerticalId);
        if (st.entryVerticalId === 'other') setShowAddIndustry(true);
        if (st.entryCustomVertical.trim()) setCustomVertical(st.entryCustomVertical);
        setIndustry(
          industrySelectionToRawLabel(st.entryVerticalId, st.entryCustomVertical, INDUSTRY_CONTEXTS),
        );
      }
      if (st.entryIndustrySubvertical.trim()) {
        setIndustrySubvertical(st.entryIndustrySubvertical);
      }
      setCompanyWizardIndex(0);
    }

    const needsBackgroundAnalysis =
      !st.onboardingEnrichment?.sources_analyzed &&
      (site ||
        st.teamLinkedUrls.length > 0 ||
        pendingDocs.length > 0 ||
        st.teamExtraNotes.trim().length > 0);

    if (needsBackgroundAnalysis) {
      void (async () => {
        const result = await runOnboardingSourceAnalysis({
          website: site || withUrlHost(st.teamCompanyWebsite),
          linkedUrls: st.teamLinkedUrls.length > 0 ? [...st.teamLinkedUrls] : teamLinkedUrls,
          docFiles: pendingDocs,
          extraNotes: st.teamExtraNotes.trim() || teamExtraNotes.trim(),
        });
        if (!result.ok) return;

        setDraftEnrichment(result.enrichment);
        if (isRecord(result.enrichment.ai_analysis)) setIndustrySuggestTag('ai');

        const patch = result.patch;
        if (patch.whatSelling && !useOnboardingStore.getState().whatSelling.trim()) {
          setWhatSelling(patch.whatSelling);
          setWhatSellingLocal(patch.whatSelling);
        }
        if (patch.industrySubvertical) {
          setIndustrySubvertical((prev) => (prev.trim() ? prev : patch.industrySubvertical!));
        }
        if (patch.customVertical?.trim()) {
          setCustomVertical((prev) => (prev.trim() ? prev : patch.customVertical!.trim()));
        }
        if (patch.verticalId ?? patch.industryId) {
          const vid = patch.verticalId ?? patch.industryId ?? '';
          setVerticalId((prev) => {
            if (prev) return prev;
            if (vid === 'other') setShowAddIndustry(true);
            if (patch.customVertical ?? patch.industryCustom) {
              setCustomVertical(patch.customVertical ?? patch.industryCustom ?? '');
            }
            setIndustry(
              industrySelectionToRawLabel(vid, patch.customVertical ?? patch.industryCustom ?? '', INDUSTRY_CONTEXTS),
            );
            return vid;
          });
        }
        const ai = isRecord(result.enrichment.ai_analysis) ? result.enrichment.ai_analysis : null;
        const orgHint =
          (typeof ai?.company_description === 'string' &&
            ai.company_description.split('.')[0]?.split('—')[0]?.trim()) ||
          '';
        if (orgHint && !useOnboardingStore.getState().organizationName.trim()) {
          setOrganizationName(orgHint.slice(0, 120));
        }

        useOnboardingStore.getState().setEntryHandoff({
          entrySourcesCompleted: true,
          teamCompanyWebsite: site || st.teamCompanyWebsite,
          teamLinkedUrls: [...st.teamLinkedUrls],
          teamExtraNotes: result.mergedContextNotes || st.teamExtraNotes,
          onboardingEnrichment: result.enrichment,
          entryVerticalId: patch.verticalId ?? patch.industryId,
          entryCustomVertical: patch.customVertical ?? patch.industryCustom,
          entryIndustrySubvertical: patch.industrySubvertical,
          whatSelling: patch.whatSelling ?? result.mergedPitch,
        });

        prefetchOnboardingSuggestions({
          enrichment: result.enrichment,
          company_identity: {
            organization_name: orgHint || organizationName.trim(),
            industry_subvertical: patch.industrySubvertical ?? industrySubvertical.trim(),
            company_website: site || withUrlHost(st.teamCompanyWebsite),
          },
        });
      })();
    } else if (st.onboardingEnrichment?.sources_analyzed) {
      prefetchOnboardingSuggestions({
        enrichment: st.onboardingEnrichment,
        company_identity: {
          organization_name: st.organizationName || organizationName.trim(),
          industry_subvertical: st.entryIndustrySubvertical || industrySubvertical.trim(),
          company_website: site || st.teamCompanyWebsite,
        },
      });
    }
  }, [
    teamFlowReady,
    teamResumeUi,
    setOrganizationName,
    setTeamCompanyWebsite,
    setIndustry,
    setWhatSelling,
    industrySubvertical,
    organizationName,
    teamExtraNotes,
    teamLinkedUrls,
  ]);

  // ─── Ensure profile (for onboarding_data.team_onboarding_draft) is loaded ─
  useEffect(() => {
    if (!teamFlowReady || !user || user.is_anonymous) return;
    if (profile) return;
    void fetchProfile();
  }, [teamFlowReady, user, profile, fetchProfile]);

  // ─── Resume gate: offer “Continue” when a server draft exists ────────────
  useEffect(() => {
    if (!teamFlowReady) return;
    const p = profile as Record<string, unknown> | null | undefined;
    if (!p) return;
    if (p.onboarding_completed) {
      try {
        sessionStorage.removeItem('sn_team_resume_dismissed');
      } catch {
        /* ignore */
      }
      teamResumeDismissedRef.current = false;
      setTeamResumeUi('ready');
      return;
    }
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search);
      if (q.get('callback') === 'true' || q.get('crm') === '1') {
        setTeamResumeUi('ready');
        return;
      }
    }
    let storedDismissed = false;
    try {
      storedDismissed = sessionStorage.getItem('sn_team_resume_dismissed') === '1';
    } catch {
      /* ignore */
    }
    if (teamResumeDismissedRef.current || storedDismissed) {
      setTeamResumeUi('ready');
      return;
    }
    const draft = getTeamOnboardingDraft(p);
    if (draft && shouldOfferTeamResume(draft)) setTeamResumeUi('prompt');
    else setTeamResumeUi('ready');
  }, [teamFlowReady, profile]);

  const applyTeamDraft = useCallback(() => {
    const p = profile as Record<string, unknown> | null | undefined;
    const draft = getTeamOnboardingDraft(p);
    if (!draft) {
      try {
        sessionStorage.removeItem('sn_team_resume_dismissed');
      } catch {
        /* ignore */
      }
      teamResumeDismissedRef.current = false;
      setTeamResumeUi('ready');
      return;
    }
    teamResumeDismissedRef.current = true;
    try {
      sessionStorage.setItem('sn_team_resume_dismissed', '1');
    } catch {
      /* ignore */
    }
    const fp = parseFlowProgress(draft.flow_progress);
    const ci = isRecord(draft.company_identity) ? draft.company_identity : null;
    const b2 = isRecord(draft.what_you_sell_block) ? draft.what_you_sell_block : null;
    const b3 = isRecord(draft.icp_block) ? draft.icp_block : null;
    const en = isRecord(draft.enrichment) ? draft.enrichment : null;

    if (ci) {
      if (typeof ci.organization_name === 'string') setOrganizationName(ci.organization_name);
      if (typeof ci.industry_vertical_id === 'string') {
        setVerticalId(ci.industry_vertical_id);
        if (ci.industry_vertical_id === 'other') setShowAddIndustry(true);
      }
      if (typeof ci.custom_industry === 'string') setCustomVertical(ci.custom_industry);
      if (typeof ci.industry_subvertical === 'string') setIndustrySubvertical(ci.industry_subvertical);
      if (typeof ci.company_stage_preset === 'string' && ci.company_stage_preset.trim()) {
        setCompanyStage(ci.company_stage_preset);
      } else if (typeof ci.company_stage === 'string') setCompanyStage(ci.company_stage);
      if (typeof ci.company_stage_custom === 'string') setCompanyStageOther(ci.company_stage_custom);
      if (typeof ci.geography_markets === 'string') setGeography(ci.geography_markets);
      if (typeof ci.headcount_total === 'string') setHeadcountTotal(ci.headcount_total);
      if (typeof ci.onboarding_team_size === 'string') setOnboardingTeamCount(ci.onboarding_team_size);
      if (Array.isArray(ci.linked_urls)) {
        setTeamLinkedUrls(ci.linked_urls.filter((u): u is string => typeof u === 'string'));
      }
      if (typeof ci.context_notes === 'string') setTeamExtraNotes(ci.context_notes);
      if (typeof ci.company_website === 'string') setTeamCompanyWebsite(ci.company_website);
      const vid = typeof ci.industry_vertical_id === 'string' ? ci.industry_vertical_id : '';
      const cus = typeof ci.custom_industry === 'string' ? ci.custom_industry : '';
      setIndustry(industrySelectionToRawLabel(vid, cus, INDUSTRY_CONTEXTS));
    }

    if (typeof en?.merged_context_notes === 'string' && en.merged_context_notes.trim()) {
      setTeamExtraNotes(en.merged_context_notes);
    }

    if (b2) {
      if (typeof b2.one_line_pitch === 'string') setWhatSellingLocal(b2.one_line_pitch);
      else if (typeof en?.merged_pitch_for_store === 'string' && en.merged_pitch_for_store.trim()) {
        setWhatSellingLocal(en.merged_pitch_for_store);
      }
      if (typeof b2.core_product_service === 'string') setSellCoreProduct(b2.core_product_service);
      if (typeof b2.key_features_or_differentiators === 'string') setSellKeyFeatures(b2.key_features_or_differentiators);
      const pm = pricingModelFromDraft(b2.pricing_model, b2.pricing_model_custom);
      if (pm.model) setSellPricingModel(pm.model);
      if (pm.custom) setSellPricingModelCustom(pm.custom);
      if (typeof b2.acv_deal_size === 'string') setSellAcvRange(b2.acv_deal_size);
      if (typeof b2.sales_cycle_length === 'string') setSellSalesCycle(b2.sales_cycle_length);
      if (typeof b2.top_competitors === 'string') setSellCompetitors(b2.top_competitors);
      if (typeof b2.deal_economics === 'string') {
        setSellDealEconomics(b2.deal_economics);
      } else {
        const legacyDeal = formatDealEconomicsFromParts({
          pricingModel: pm.model,
          pricingModelCustom: pm.custom,
          acvRange: typeof b2.acv_deal_size === 'string' ? b2.acv_deal_size : '',
          salesCycle: typeof b2.sales_cycle_length === 'string' ? b2.sales_cycle_length : '',
        });
        if (legacyDeal) setSellDealEconomics(legacyDeal);
      }
      if (
        (typeof b2.one_line_pitch !== 'string' || !b2.one_line_pitch.trim()) &&
        typeof b2.core_product_service === 'string'
      ) {
        const p = pitchFromCoreOffer(b2.core_product_service);
        if (p) setWhatSellingLocal(p);
      }
    } else if (typeof en?.merged_pitch_for_store === 'string' && en.merged_pitch_for_store.trim()) {
      setWhatSellingLocal(en.merged_pitch_for_store);
    }

    if (b3) {
      if (typeof b3.ideal_customer_profile === 'string') setIcpSummary(b3.ideal_customer_profile);
      const buyerParsed = parsePrimaryBuyerPersona(
        typeof b3.primary_buyer_persona === 'string' ? b3.primary_buyer_persona : '',
        typeof b3.primary_buyer_role === 'string' ? b3.primary_buyer_role : undefined,
        typeof b3.primary_buyer_first_call_priorities === 'string'
          ? b3.primary_buyer_first_call_priorities
          : undefined,
      );
      setIcpPrimaryBuyerRole(buyerParsed.role);
      setIcpPrimaryBuyerCares(buyerParsed.cares);
      if (typeof b3.secondary_personas === 'string') setIcpSecondaryPersonas(b3.secondary_personas);
      if (typeof b3.pain_points === 'string') setIcpPainPoints(b3.pain_points);
      if (typeof b3.common_objections === 'string') setIcpObjections(b3.common_objections);
      if (typeof b3.trigger_events === 'string') setIcpTriggerEvents(b3.trigger_events);
    }

    const gl = isRecord(draft.great_looks_block) ? draft.great_looks_block : null;
    if (gl) {
      if (typeof gl.top_performer_description === 'string') setGreatTopPerformer(gl.top_performer_description);
      if (typeof gl.key_metrics === 'string') setGreatKeyMetrics(gl.key_metrics);
      if (typeof gl.new_hire_failure_reasons === 'string') setGreatNewHireFailure(gl.new_hire_failure_reasons);
      if (typeof gl.win_story_example === 'string') setGreatWinStory(gl.win_story_example);
      if (typeof gl.loss_story_example === 'string') setGreatLossStory(gl.loss_story_example);
    }
    const cu = isRecord(draft.culture_block) ? draft.culture_block : null;
    if (cu) {
      const voice = parseVoiceStylesFromDraft(cu);
      setCultureVoiceStyleIds(voice.ids);
      setCultureVoiceStyleCustom(voice.custom);
      if (typeof cu.core_values === 'string') setCultureCoreValues(cu.core_values);
      if (typeof cu.day_one_pride === 'string') setCultureDayOnePride(cu.day_one_pride);
      if (typeof cu.off_limits === 'string') setCultureOffLimits(cu.off_limits);
    }

    const stb = isRecord(draft.sales_team_block) ? draft.sales_team_block : null;
    if (stb) {
      if (typeof stb.geography_markets === 'string') setGeography(stb.geography_markets);
      if (typeof stb.headcount_total === 'string') setHeadcountTotal(stb.headcount_total);
      if (typeof stb.onboarding_team_size === 'string') setOnboardingTeamCount(stb.onboarding_team_size);
      if (typeof stb.team_structure === 'string') setSalesTeamStructure(stb.team_structure);
    }

    const spb = isRecord(draft.sales_process_block) ? draft.sales_process_block : null;
    if (spb) {
      if (typeof spb.sales_motion === 'string') setProcessSalesMotion(spb.sales_motion);
      if (typeof spb.scripts_and_closing === 'string') setProcessScriptsClosing(spb.scripts_and_closing);
      if (!b2?.acv_deal_size && typeof spb.acv_deal_size === 'string') setSellAcvRange(spb.acv_deal_size);
      if (!b2?.sales_cycle_length && typeof spb.sales_cycle_length === 'string') setSellSalesCycle(spb.sales_cycle_length);
    }

    if (en) setDraftEnrichment(en);

    const mergedPitch =
      (typeof b2?.one_line_pitch === 'string' ? b2.one_line_pitch.trim() : '') ||
      (typeof en?.merged_pitch_for_store === 'string' ? en.merged_pitch_for_store.trim() : '') ||
      '';
    if (mergedPitch) setWhatSelling(mergedPitch);

    setStep(fp.team_flow_step);
    setCompanyWizardIndex(fp.company_wizard_index ?? 0);
    if (typeof fp.team_structure_wizard_index === 'number') {
      setTeamStructureWizardIndex(fp.team_structure_wizard_index);
    }
    if (typeof fp.process_wizard_index === 'number') {
      setProcessWizardIndex(fp.process_wizard_index);
    }
    setSellWizardIndex(fp.sell_wizard_index ?? 0);
    setIcpWizardIndex(fp.icp_wizard_index ?? 0);
    setGreatWizardIndex(fp.great_wizard_index ?? 0);
    setCultureWizardIndex(fp.culture_wizard_index ?? 0);
    setDraftSyncVersion((n) => n + 1);
    teamDraftHydrateRanRef.current = true;
    setTeamResumeUi('ready');
  }, [profile, setOrganizationName, setTeamCompanyWebsite, setIndustry, setWhatSelling]);

  // ─── After reload: restore wizard positions from server draft if user already dismissed the resume modal ─
  useEffect(() => {
    if (!teamFlowReady || !profile) return;
    const p = profile as Record<string, unknown>;
    if (p.onboarding_completed) return;
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem('sn_team_resume_dismissed') === '1';
    } catch {
      return;
    }
    if (!dismissed) return;
    if (teamDraftHydrateRanRef.current) return;
    const draft = getTeamOnboardingDraft(p);
    if (!draft || !shouldOfferTeamResume(draft)) {
      try {
        sessionStorage.removeItem('sn_team_resume_dismissed');
      } catch {
        /* ignore */
      }
      return;
    }
    teamDraftHydrateRanRef.current = true;
    applyTeamDraft();
  }, [teamFlowReady, profile, applyTeamDraft]);

  useEffect(() => {
    if (teamResumeUi !== 'ready') return;
    if (!user || user.is_anonymous) return;
    const prof = profile as { onboarding_completed?: boolean } | null | undefined;
    if (prof?.onboarding_completed) return;
    const t = window.setTimeout(() => {
      const site = withUrlHost(teamCompanyWebsite).trim();
      const prev = getTeamOnboardingDraft(profile as Record<string, unknown> | null | undefined);
      const prevEn = isRecord(prev?.enrichment) ? { ...(prev!.enrichment as Record<string, unknown>) } : {};
      const flow_progress: TeamOnboardingFlowProgress = {
        team_flow_step: step,
        company_wizard_index: companyWizardIndex,
        company_wizard_schema_version: COMPANY_WIZARD_SCHEMA_VERSION,
        sell_wizard_index: sellWizardIndex,
        icp_wizard_index: icpWizardIndex,
        great_wizard_index: greatWizardIndex,
        culture_wizard_index: cultureWizardIndex,
      };
      const company_identity: Record<string, unknown> = {
        organization_name: organizationName.trim(),
        industry_vertical_id: verticalId,
        industry_subvertical: industrySubvertical.trim(),
        company_stage:
          companyStage === 'Other'
            ? companyStageOther.trim() || 'Other'
            : companyStage.trim(),
        company_stage_preset: companyStage,
        company_stage_custom: companyStage === 'Other' ? companyStageOther.trim() : '',
        geography_markets: geography.trim(),
        headcount_total: headcountTotal.trim(),
        onboarding_team_size: onboardingTeamCount.trim(),
        linked_urls: [...teamLinkedUrls],
        context_notes: teamExtraNotes.trim(),
        company_website: site || undefined,
        source_document_names: teamSourceDocs.map((d) => d.file.name),
        ...(verticalId === 'other' ? { custom_industry: customVertical.trim() } : {}),
      };
      void saveTeamOnboardingDraft({
        company_identity,
        enrichment: {
          ...prevEn,
          merged_pitch_for_store: whatSellingLocal.trim(),
          merged_context_notes: teamExtraNotes.trim(),
        },
        sales_team_block: {
          geography_markets: geography.trim(),
          headcount_total: headcountTotal.trim(),
          onboarding_team_size: onboardingTeamCount.trim(),
          team_structure: salesTeamStructure.trim(),
        },
        what_you_sell_block: {
          one_line_pitch: pitchFromCoreOffer(sellCoreProduct) || whatSellingLocal.trim(),
          core_product_service: sellCoreProduct.trim(),
          key_features_or_differentiators: sellKeyFeatures.trim(),
          top_competitors: sellCompetitors.trim(),
          ...(sellDealEconomics.trim() ? { deal_economics: sellDealEconomics.trim() } : {}),
          ...(sellPricingModel ? { pricing_model: sellPricingModel } : {}),
          ...(sellPricingModel === 'other' && sellPricingModelCustom.trim()
            ? { pricing_model_custom: sellPricingModelCustom.trim() }
            : {}),
          ...(sellAcvRange.trim() ? { acv_deal_size: sellAcvRange.trim() } : {}),
          ...(sellSalesCycle.trim() ? { sales_cycle_length: sellSalesCycle.trim() } : {}),
        },
        sales_process_block: {
          sales_motion: processSalesMotion.trim(),
          scripts_and_closing: processScriptsClosing.trim(),
        },
        icp_block: {
          ideal_customer_profile: icpSummary.trim(),
          primary_buyer_role: icpPrimaryBuyerRole.trim(),
          primary_buyer_first_call_priorities: icpPrimaryBuyerCares.trim(),
          primary_buyer_persona: formatPrimaryBuyerPersona(icpPrimaryBuyerRole, icpPrimaryBuyerCares),
          secondary_personas: icpSecondaryPersonas.trim(),
          pain_points: icpPainPoints.trim(),
          common_objections: icpObjections.trim(),
          trigger_events: icpTriggerEvents.trim(),
        },
        great_looks_block: {
          top_performer_description: greatTopPerformer.trim(),
          key_metrics: greatKeyMetrics.trim(),
          new_hire_failure_reasons: greatNewHireFailure.trim(),
          win_story_example: greatWinStory.trim(),
          loss_story_example: greatLossStory.trim(),
        },
        culture_block: {
          ...buildVoiceStylePersistence(cultureVoiceStyleIds, cultureVoiceStyleCustom),
          core_values: cultureCoreValues.trim(),
          day_one_pride: cultureDayOnePride.trim(),
          off_limits: cultureOffLimits.trim(),
        },
        flow_progress,
      })
        .then(() => { void fetchProfile(); })
        .catch((e) => console.warn('[onboarding/team] draft autosave failed', e));
    }, 1000);
    return () => clearTimeout(t);
  }, [
    teamResumeUi,
    user,
    profile,
    fetchProfile,
    step,
    companyWizardIndex,
    sellWizardIndex,
    icpWizardIndex,
    greatWizardIndex,
    cultureWizardIndex,
    greatTopPerformer,
    greatKeyMetrics,
    greatNewHireFailure,
    greatWinStory,
    greatLossStory,
    cultureVoiceStyleIds,
    cultureVoiceStyleCustom,
    cultureCoreValues,
    cultureDayOnePride,
    cultureOffLimits,
    organizationName,
    teamCompanyWebsite,
    verticalId,
    customVertical,
    industrySubvertical,
    companyStage,
    companyStageOther,
    geography,
    headcountTotal,
    onboardingTeamCount,
    teamLinkedUrls,
    teamExtraNotes,
    teamSourceDocs,
    whatSellingLocal,
    sellCoreProduct,
    sellKeyFeatures,
    sellDealEconomics,
    sellPricingModel,
    sellPricingModelCustom,
    sellAcvRange,
    sellSalesCycle,
    sellCompetitors,
    processSalesMotion,
    processScriptsClosing,
    salesTeamStructure,
    icpSummary,
    icpPrimaryBuyerRole,
    icpPrimaryBuyerCares,
    icpSecondaryPersonas,
    icpPainPoints,
    icpObjections,
    icpTriggerEvents,
  ]);

  const rawLabel = useMemo(() => {
    if (!verticalId) return '';
    return industrySelectionToRawLabel(verticalId, customVertical, INDUSTRY_CONTEXTS).trim();
  }, [verticalId, customVertical]);

  /** Notes & context are optional; sub-vertical allows short acronyms (e.g. “AI”). */
  const teamCreateStep0Gate = useMemo(() => {
    if (teamStep0ProfileBusy) {
      return { canSubmit: false as const, submitDisabledHint: null as string | null };
    }
    const hasSources = hasCompanySourcesInput({
      website: teamCompanyWebsite,
      linkedUrls: teamLinkedUrls,
      docCount: teamSourceDocs.length,
      notes: teamExtraNotes,
    });
    const checks: Array<{ ok: boolean; hint: string }> = [
      ...(entrySourcesCompleted
        ? []
        : [{ ok: hasSources, hint: 'Add your website, a URL, a document, or a short note about your company.' }]),
      { ok: organizationName.trim().length >= 2, hint: 'Add your company name (2+ characters).' },
      { ok: !!verticalId, hint: 'Select an industry.' },
      {
        ok: !(verticalId === 'other' && customVertical.trim().length < 2),
        hint: 'Describe your industry (2+ characters).',
      },
      { ok: rawLabel.length >= 2, hint: 'Complete your industry selection.' },
      {
        ok: industrySubvertical.trim().length >= 2,
        hint: 'Add your market niche (2+ characters).',
      },
    ];
    const failed = checks.find((c) => !c.ok);
    return {
      canSubmit: !failed,
      submitDisabledHint: failed?.hint ?? null,
    };
  }, [
    teamStep0ProfileBusy,
    teamCompanyWebsite,
    teamLinkedUrls,
    teamSourceDocs.length,
    teamExtraNotes,
    organizationName,
    verticalId,
    customVertical,
    rawLabel,
    industrySubvertical,
    entrySourcesCompleted,
  ]);

  const blockTeamGate = useMemo(() => {
    if (blockTeamBusy) return { canSubmit: false as const, hint: null as string | null };
    const checks = [
      { ok: geography.trim().length >= 2, hint: 'Add geography / markets served.' },
      { ok: headcountTotal.trim().length >= 1, hint: 'Enter company headcount.' },
      { ok: salesTeamStructure.trim().length >= 20, hint: 'Describe how your sales team is structured.' },
    ];
    const failed = checks.find((c) => !c.ok);
    return { canSubmit: !failed, hint: failed?.hint ?? null };
  }, [blockTeamBusy, geography, headcountTotal, salesTeamStructure]);

  const blockProcessGate = useMemo(() => {
    if (blockProcessBusy) return { canSubmit: false as const, hint: null as string | null };
    const checks = [
      { ok: processSalesMotion.trim().length >= 2, hint: 'Select how your team sells.' },
    ];
    const failed = checks.find((c) => !c.ok);
    return { canSubmit: !failed, hint: failed?.hint ?? null };
  }, [blockProcessBusy, processSalesMotion]);

  const canSubmitTeamCreate = teamCreateStep0Gate.canSubmit;
  const teamCreateSubmitDisabledHint = teamCreateStep0Gate.submitDisabledHint;

  const block2Gate = useMemo(() => {
    if (block2Busy) return { canSubmit: false as const, hint: null as string | null };
    const checks: Array<{ ok: boolean; hint: string }> = [
      { ok: answerHasRealContent(sellCoreProduct, 40), hint: 'Describe core product / service (about 40+ characters).' },
      { ok: answerHasRealContent(sellKeyFeatures, 20), hint: 'Add key features or differentiators (20+ characters).' },
      { ok: answerHasRealContent(sellCompetitors, 10), hint: 'List top competitors (10+ characters).' },
    ];
    const failed = checks.find((c) => !c.ok);
    return { canSubmit: !failed, hint: failed?.hint ?? null };
  }, [block2Busy, sellCoreProduct, sellKeyFeatures, sellCompetitors]);

  const canSubmitBlock2 = block2Gate.canSubmit;
  const block2SubmitDisabledHint = block2Gate.hint;

  const block3Gate = useMemo(() => {
    if (block3Busy) return { canSubmit: false as const, hint: null as string | null };
    const checks: Array<{ ok: boolean; hint: string }> = [
      {
        ok: answerHasRealContent(icpSummary, 20),
        hint: 'Describe your ICP — industry, size, geography (replace placeholder text).',
      },
      {
        ok: primaryBuyerStepValid(icpPrimaryBuyerRole, icpPrimaryBuyerCares),
        hint: 'Add buyer role (3+ characters) and what they care about on the first call (10+ characters).',
      },
      { ok: answerHasRealContent(icpPainPoints, 20), hint: 'List top customer pain points (20+ characters).' },
      {
        ok: objectionsStepValid(icpObjections),
        hint: 'Add objections as pairs: objection | how you handle it (one per line).',
      },
    ];
    const failed = checks.find((c) => !c.ok);
    return { canSubmit: !failed, hint: failed?.hint ?? null };
  }, [block3Busy, icpSummary, icpPrimaryBuyerRole, icpPrimaryBuyerCares, icpPainPoints, icpObjections]);

  const canSubmitBlock3 = block3Gate.canSubmit;
  const block3SubmitDisabledHint = block3Gate.hint;

  const block4Gate = useMemo(() => {
    if (block4Busy) return { canSubmit: false as const, hint: null as string | null };
    const wo = (s: string) => wordsOverLimit(s) > 0;
    const checks: Array<{ ok: boolean; hint: string }> = [
      {
        ok: answerHasRealContent(greatTopPerformer, 40) && !wo(greatTopPerformer),
        hint: 'Describe your best or ideal rep (about 40+ characters), max 400 words per answer.',
      },
      {
        ok: greatKeyMetrics.trim().length >= 12 && !wo(greatKeyMetrics),
        hint: 'Add how performance is measured (12+ characters), max 400 words.',
      },
      { ok: greatNewHireFailure.trim().length >= 20 && !wo(greatNewHireFailure), hint: 'Describe ramp failure patterns (max 400 words).' },
      { ok: !greatWinStory.trim() || !wo(greatWinStory), hint: 'Win story exceeds 400 words — shorten or attach a doc.' },
      { ok: !greatLossStory.trim() || !wo(greatLossStory), hint: 'Loss story exceeds 400 words — shorten or attach a doc.' },
    ];
    const failed = checks.find((c) => !c.ok);
    return { canSubmit: !failed, hint: failed?.hint ?? null };
  }, [block4Busy, greatTopPerformer, greatKeyMetrics, greatNewHireFailure, greatWinStory, greatLossStory]);

  const canSubmitBlock4 = block4Gate.canSubmit;
  const block4SubmitDisabledHint = block4Gate.hint;

  const block5Gate = useMemo(() => {
    if (block5Busy) return { canSubmit: false as const, hint: null as string | null };
    const wo = (s: string) => wordsOverLimit(s) > 0;
    const checks: Array<{ ok: boolean; hint: string }> = [
      {
        ok:
          (() => {
            const preset = cultureVoiceStyleIds.filter((id) => id !== 'other');
            const hasOther = cultureVoiceStyleIds.includes('other');
            const n = preset.length + (hasOther ? 1 : 0);
            return n >= 1 && n <= 3 && (!hasOther || cultureVoiceStyleCustom.trim().length >= 8);
          })(),
        hint: 'Select 1 to 3 voice traits, or choose Other and describe (8+ characters).',
      },
      {
        ok: answerHasRealContent(cultureCoreValues, 20) && !wo(cultureCoreValues),
        hint: 'Add core values — one per line (max 400 words).',
      },
      {
        ok: answerHasRealContent(cultureDayOnePride, 20) && !wo(cultureDayOnePride),
        hint: 'Describe what you tell every new hire in week one (max 400 words).',
      },
      {
        ok:
          cultureOffLimits
            .trim()
            .split(/\n/)
            .map((l) => l.trim().replace(/^[-•*]\s*/, ''))
            .filter((l) => l.length >= 3).length >= 2 && !wo(cultureOffLimits),
        hint: 'Add at least two off-limits rules — one per line (max 400 words).',
      },
    ];
    const failed = checks.find((c) => !c.ok);
    return { canSubmit: !failed, hint: failed?.hint ?? null };
  }, [
    block5Busy,
    cultureVoiceStyleIds,
    cultureVoiceStyleCustom,
    cultureCoreValues,
    cultureDayOnePride,
    cultureOffLimits,
  ]);

  const canSubmitBlock5 = block5Gate.canSubmit;
  const block5SubmitDisabledHint = block5Gate.hint;

  const blockTeamSubmitDisabledHint = blockTeamGate.hint;
  const blockProcessSubmitDisabledHint = blockProcessGate.hint;

  const exitToFinalReview = useCallback(() => {
    setReturnToFinalReview(false);
    setStep(TEAM_FINAL_REVIEW_STEP);
  }, []);

  const startFinalReviewEdit = useCallback(
    (
      targetStep: number,
      wizard?: {
        companyWizardIndex?: number;
        teamStructureWizardIndex?: number;
        icpWizardIndex?: number;
        sellWizardIndex?: number;
        processWizardIndex?: number;
        greatWizardIndex?: number;
        cultureWizardIndex?: number;
      },
    ) => {
      setReturnToFinalReview(true);
      setSubmitError(null);
      setStep(targetStep);
      if (wizard?.companyWizardIndex != null) setCompanyWizardIndex(wizard.companyWizardIndex);
      if (wizard?.teamStructureWizardIndex != null) setTeamStructureWizardIndex(wizard.teamStructureWizardIndex);
      if (wizard?.icpWizardIndex != null) setIcpWizardIndex(wizard.icpWizardIndex);
      if (wizard?.sellWizardIndex != null) setSellWizardIndex(wizard.sellWizardIndex);
      if (wizard?.processWizardIndex != null) setProcessWizardIndex(wizard.processWizardIndex);
      if (wizard?.greatWizardIndex != null) setGreatWizardIndex(wizard.greatWizardIndex);
      if (wizard?.cultureWizardIndex != null) setCultureWizardIndex(wizard.cultureWizardIndex);
    },
    [],
  );

  const suggestionContext: OnboardingSuggestionContext = useMemo(() => {
    const company_identity: Record<string, unknown> = {
      organization_name: organizationName.trim(),
      industry_vertical_id: verticalId,
      industry_subvertical: industrySubvertical.trim(),
      company_website: withUrlHost(teamCompanyWebsite).trim() || undefined,
      linked_urls: [...teamLinkedUrls],
      context_notes: teamExtraNotes.trim(),
      ...(verticalId === 'other' ? { custom_industry: customVertical.trim() } : {}),
    };
    const ctx: OnboardingSuggestionContext = { company_identity };
    if (draftEnrichment && Object.keys(draftEnrichment).length > 0) {
      ctx.enrichment = draftEnrichment;
    }
    if (
      geography.trim() ||
      headcountTotal.trim() ||
      onboardingTeamCount.trim() ||
      salesTeamStructure.trim()
    ) {
      ctx.sales_team_block = {
        geography_markets: geography.trim(),
        headcount_total: headcountTotal.trim(),
        onboarding_team_size: onboardingTeamCount.trim(),
        team_structure: salesTeamStructure.trim(),
      };
    }
    if (
      whatSellingLocal.trim() ||
      sellCoreProduct.trim() ||
      sellKeyFeatures.trim() ||
      sellPricingModel ||
      sellAcvRange.trim() ||
      sellSalesCycle.trim() ||
      sellCompetitors.trim()
    ) {
      ctx.what_you_sell_block = {
        one_line_pitch: pitchFromCoreOffer(sellCoreProduct) || whatSellingLocal.trim(),
        core_product_service: sellCoreProduct.trim(),
        key_features_or_differentiators: sellKeyFeatures.trim(),
        top_competitors: sellCompetitors.trim(),
        ...(sellDealEconomics.trim() ? { deal_economics: sellDealEconomics.trim() } : {}),
        ...(sellPricingModel ? { pricing_model: sellPricingModel } : {}),
        ...(sellPricingModel === 'other' && sellPricingModelCustom.trim()
          ? { pricing_model_custom: sellPricingModelCustom.trim() }
          : {}),
        ...(sellAcvRange.trim() ? { acv_deal_size: sellAcvRange.trim() } : {}),
        ...(sellSalesCycle.trim() ? { sales_cycle_length: sellSalesCycle.trim() } : {}),
      };
    }
    if (icpSummary.trim() || icpPrimaryBuyerRole.trim() || icpPrimaryBuyerCares.trim()) {
      ctx.icp_block = {
        ideal_customer_profile: icpSummary.trim(),
        primary_buyer_role: icpPrimaryBuyerRole.trim(),
        primary_buyer_first_call_priorities: icpPrimaryBuyerCares.trim(),
        primary_buyer_persona: formatPrimaryBuyerPersona(icpPrimaryBuyerRole, icpPrimaryBuyerCares),
        secondary_personas: icpSecondaryPersonas.trim(),
        pain_points: icpPainPoints.trim(),
        common_objections: icpObjections.trim(),
        trigger_events: icpTriggerEvents.trim(),
      };
    }
    if (processSalesMotion.trim() || processScriptsClosing.trim()) {
      ctx.sales_process_block = {
        sales_motion: processSalesMotion.trim(),
        scripts_and_closing: processScriptsClosing.trim(),
      };
    }
    if (greatTopPerformer.trim() || greatKeyMetrics.trim()) {
      ctx.great_looks_block = {
        top_performer_description: greatTopPerformer.trim(),
        key_metrics: greatKeyMetrics.trim(),
        new_hire_failure_reasons: greatNewHireFailure.trim(),
        win_story_example: greatWinStory.trim(),
        loss_story_example: greatLossStory.trim(),
      };
    }
    if (cultureCoreValues.trim() || cultureVoiceStyleIds.length > 0) {
      ctx.culture_block = {
        ...buildVoiceStylePersistence(cultureVoiceStyleIds, cultureVoiceStyleCustom),
        core_values: cultureCoreValues.trim(),
        day_one_pride: cultureDayOnePride.trim(),
        off_limits: cultureOffLimits.trim(),
      };
    }
    return ctx;
  }, [
    organizationName,
    verticalId,
    industrySubvertical,
    teamCompanyWebsite,
    teamLinkedUrls,
    teamExtraNotes,
    customVertical,
    draftEnrichment,
    geography,
    headcountTotal,
    onboardingTeamCount,
    salesTeamStructure,
    whatSellingLocal,
    sellCoreProduct,
    sellKeyFeatures,
    sellDealEconomics,
    sellPricingModel,
    sellPricingModelCustom,
    sellAcvRange,
    sellSalesCycle,
    sellCompetitors,
    icpSummary,
    icpPrimaryBuyerRole,
    icpPrimaryBuyerCares,
    icpSecondaryPersonas,
    icpPainPoints,
    icpObjections,
    icpTriggerEvents,
    processSalesMotion,
    processScriptsClosing,
    greatTopPerformer,
    greatKeyMetrics,
    greatNewHireFailure,
    greatWinStory,
    greatLossStory,
    cultureVoiceStyleIds,
    cultureVoiceStyleCustom,
    cultureCoreValues,
    cultureDayOnePride,
    cultureOffLimits,
  ]);

  usePrefetchOnboardingSuggestions(suggestionContext);

  const autoFillHandlers = useMemo(
    () => ({
      getOrganizationName: () => organizationName,
      setOrganizationName,
      getVerticalId: () => verticalId,
      setVerticalId,
      getCustomVertical: () => customVertical,
      setCustomVertical,
      setShowAddIndustry,
      setIndustrySuggestTag,
      getIndustrySubvertical: () => industrySubvertical,
      setIndustrySubvertical,
      getGeography: () => geography,
      setGeography,
      getSalesTeamStructure: () => salesTeamStructure,
      setSalesTeamStructure,
      getSellCoreProduct: () => sellCoreProduct,
      setSellCoreProduct: handleSellCoreProductChange,
      getSellKeyFeatures: () => sellKeyFeatures,
      setSellKeyFeatures,
      getSellCompetitors: () => sellCompetitors,
      setSellCompetitors,
      getSellDealEconomics: () => sellDealEconomics,
      setSellDealEconomics,
      getWhatSellingLocal: () => whatSellingLocal,
      setWhatSellingLocal: (v: string) => {
        setWhatSellingLocal(v);
        setWhatSelling(v);
      },
      setWhatSelling,
      getIcpSummary: () => icpSummary,
      setIcpSummary,
      getIcpPrimaryBuyerRole: () => icpPrimaryBuyerRole,
      setIcpPrimaryBuyerRole,
      getIcpPrimaryBuyerCares: () => icpPrimaryBuyerCares,
      setIcpPrimaryBuyerCares,
      getIcpSecondaryPersonas: () => icpSecondaryPersonas,
      setIcpSecondaryPersonas,
      getIcpPainPoints: () => icpPainPoints,
      setIcpPainPoints,
      getIcpObjections: () => icpObjections,
      setIcpObjections,
      getIcpTriggerEvents: () => icpTriggerEvents,
      setIcpTriggerEvents,
      getProcessScriptsClosing: () => processScriptsClosing,
      setProcessScriptsClosing,
      getCultureCoreValues: () => cultureCoreValues,
      setCultureCoreValues,
      getCultureDayOnePride: () => cultureDayOnePride,
      setCultureDayOnePride,
      getCultureOffLimits: () => cultureOffLimits,
      setCultureOffLimits,
      getGreatTopPerformer: () => greatTopPerformer,
      setGreatTopPerformer,
      getGreatKeyMetrics: () => greatKeyMetrics,
      setGreatKeyMetrics,
      getGreatNewHireFailure: () => greatNewHireFailure,
      setGreatNewHireFailure,
    }),
    [
      organizationName,
      setOrganizationName,
      verticalId,
      customVertical,
      industrySubvertical,
      geography,
      salesTeamStructure,
      sellCoreProduct,
      handleSellCoreProductChange,
      sellKeyFeatures,
      sellCompetitors,
      sellDealEconomics,
      whatSellingLocal,
      setWhatSelling,
      icpSummary,
      icpPrimaryBuyerRole,
      icpPrimaryBuyerCares,
      icpSecondaryPersonas,
      icpPainPoints,
      icpObjections,
      icpTriggerEvents,
      processScriptsClosing,
      cultureCoreValues,
      cultureDayOnePride,
      cultureOffLimits,
      greatTopPerformer,
      greatKeyMetrics,
      greatNewHireFailure,
    ],
  );

  useAutoApplyOnboardingSuggestions(suggestionContext, autoFillHandlers);

  const handleSourcesAnalyzed = useCallback((enrichment: Record<string, unknown>) => {
    setDraftEnrichment((prev) => ({ ...(prev ?? {}), ...enrichment }));
    if (isRecord(enrichment.ai_analysis)) setIndustrySuggestTag('ai');
    prefetchOnboardingSuggestions({ enrichment, company_identity: { organization_name: organizationName.trim() } });
  }, [organizationName]);

  const finalReviewSections: ReviewSection[] = useMemo(() => {
    const sourceSummary = [
      teamCompanyWebsite.trim(),
      teamLinkedUrls.length ? `${teamLinkedUrls.length} URL${teamLinkedUrls.length === 1 ? '' : 's'}` : '',
      teamSourceDocs.length ? `${teamSourceDocs.length} doc${teamSourceDocs.length === 1 ? '' : 's'}` : '',
      teamExtraNotes.trim() ? 'Notes' : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return [
      {
        id: 'company',
        title: 'Company setup',
        rows: [
          ...(sourceSummary
            ? [
                {
                  id: 'src',
                  label: entrySourcesCompleted ? 'Sources (from entry)' : 'Sources',
                  value: sourceSummary,
                  ...(entrySourcesCompleted
                    ? {}
                    : { onEdit: () => startFinalReviewEdit(0, { companyWizardIndex: 0 }) }),
                },
              ]
            : []),
          {
            id: 'org',
            label: 'Organization',
            value: organizationName.trim() || '—',
            onEdit: () =>
              startFinalReviewEdit(0, {
                companyWizardIndex: entrySourcesCompleted ? 0 : 1,
              }),
          },
          {
            id: 'ind',
            label: 'Industry',
            value: rawLabel || '—',
            onEdit: () =>
              startFinalReviewEdit(0, {
                companyWizardIndex: entrySourcesCompleted ? 1 : 2,
              }),
          },
          {
            id: 'sub',
            label: 'Market niche',
            value: industrySubvertical.trim() || '—',
            onEdit: () =>
              startFinalReviewEdit(0, {
                companyWizardIndex: entrySourcesCompleted ? 2 : 3,
              }),
          },
        ],
      },
      {
        id: 'team',
        title: 'Sales team structure',
        rows: [
          {
            id: 'geo',
            label: 'Geography / markets',
            value: geography.trim() || '—',
            onEdit: () => startFinalReviewEdit(1, { teamStructureWizardIndex: 0 }),
          },
          {
            id: 'hc',
            label: 'Company headcount',
            value: headcountTotal.trim() || '—',
            onEdit: () => startFinalReviewEdit(1, { teamStructureWizardIndex: 1 }),
          },
          ...(workspaceTeamSizeLabel
            ? [
                {
                  id: 'ws',
                  label: 'Workspace size (from signup)',
                  value: workspaceTeamSizeLabel,
                },
              ]
            : []),
          {
            id: 'struct',
            label: 'Team structure',
            value: salesTeamStructure.trim() || '—',
            onEdit: () => startFinalReviewEdit(1, { teamStructureWizardIndex: 2 }),
          },
        ],
      },
      {
        id: 'icp',
        title: 'Ideal customer profile',
        rows: [
          {
            id: 'icp-buyer',
            label: 'ICP & primary buyer',
            value: formatIcpAndBuyer(icpSummary, icpPrimaryBuyerRole, icpPrimaryBuyerCares),
            onEdit: () => startFinalReviewEdit(2, { icpWizardIndex: 0 }),
          },
          {
            id: 'pain',
            label: 'Pain points',
            value: icpPainPoints.trim() || '—',
            onEdit: () => startFinalReviewEdit(2, { icpWizardIndex: 1 }),
          },
          {
            id: 'obj',
            label: 'Objections',
            value: icpObjections.trim() || '—',
            onEdit: () => startFinalReviewEdit(2, { icpWizardIndex: 2 }),
          },
          {
            id: 'nuance',
            label: 'Buyer nuance (optional)',
            value: formatBuyerNuance(icpSecondaryPersonas, icpTriggerEvents) || '—',
            onEdit: () => startFinalReviewEdit(2, { icpWizardIndex: 3 }),
          },
        ],
      },
      {
        id: 'sell',
        title: 'Products & services',
        rows: [
          {
            id: 'core',
            label: 'Core offer',
            value: sellCoreProduct.trim() || '—',
            onEdit: () => startFinalReviewEdit(3, { sellWizardIndex: 0 }),
          },
          {
            id: 'feat',
            label: 'Differentiators',
            value: sellKeyFeatures.trim() || '—',
            onEdit: () => startFinalReviewEdit(3, { sellWizardIndex: 1 }),
          },
          {
            id: 'comp',
            label: 'Competitors',
            value: sellCompetitors.trim() || '—',
            onEdit: () => startFinalReviewEdit(3, { sellWizardIndex: 2 }),
          },
          {
            id: 'deal',
            label: 'Deal economics (optional)',
            value: sellDealEconomics.trim() || '—',
            onEdit: () => startFinalReviewEdit(3, { sellWizardIndex: 3 }),
          },
        ],
      },
      {
        id: 'process',
        title: 'Sales process',
        rows: [
          {
            id: 'motion',
            label: 'Sales motion',
            value: processSalesMotion.trim() || '—',
            onEdit: () => startFinalReviewEdit(4, { processWizardIndex: 0 }),
          },
          {
            id: 'scripts',
            label: 'Scripts & closing',
            value: processScriptsClosing.trim() || '—',
            onEdit: () => startFinalReviewEdit(4, { processWizardIndex: 1 }),
          },
        ],
      },
      {
        id: 'great',
        title: 'Training customization',
        rows: [
          {
            id: 'tp',
            label: 'Best rep & metrics',
            value: formatTopPerformerWithMetrics(greatTopPerformer, greatKeyMetrics),
            onEdit: () => startFinalReviewEdit(5, { greatWizardIndex: 0 }),
          },
          {
            id: 'ramp',
            label: 'Ramp & failure',
            value: greatNewHireFailure.trim() || '—',
            onEdit: () => startFinalReviewEdit(5, { greatWizardIndex: 1 }),
          },
          {
            id: 'story',
            label: 'Deal story (optional)',
            value: formatWinLossStory(greatWinStory, greatLossStory) || '—',
            onEdit: () => startFinalReviewEdit(5, { greatWizardIndex: 2 }),
          },
        ],
      },
      {
        id: 'culture',
        title: 'Communication standards',
        rows: [
          {
            id: 'voice',
            label: 'Voice & tone',
            value: formatVoiceReviewDisplay(cultureVoiceStyleIds, cultureVoiceStyleCustom),
            onEdit: () => startFinalReviewEdit(6, { cultureWizardIndex: 0 }),
          },
          {
            id: 'val',
            label: 'Values & day-one pride',
            value: formatCultureFoundation(cultureCoreValues, cultureDayOnePride),
            onEdit: () => startFinalReviewEdit(6, { cultureWizardIndex: 1 }),
          },
          {
            id: 'off',
            label: 'Off-limits / guardrails',
            value: cultureOffLimits.trim() || '—',
            onEdit: () => startFinalReviewEdit(6, { cultureWizardIndex: 2 }),
          },
        ],
      },
      {
        id: 'integrations',
        title: 'AI training data',
        rows: [
          {
            id: 'crm',
            label: 'CRM & deal history',
            value: crmTouched ? 'Connected during this session' : 'Not connected',
            onEdit: () => startFinalReviewEdit(7),
          },
          {
            id: 'recordings',
            label: 'Call & meeting recordings',
            value: docTouched && docFile ? docFile.name : 'None uploaded yet',
            onEdit: () => startFinalReviewEdit(7),
          },
          {
            id: 'web',
            label: 'Website enrichment',
            value: isValidCompanyWebsiteUrl(teamCompanyWebsite)
              ? teamCompanyWebsite.trim()
              : 'Not set',
            ...(entrySourcesCompleted
              ? {}
              : {
                  onEdit: () => startFinalReviewEdit(0, { companyWizardIndex: 0 }),
                }),
          },
          ...(teamSourceDocs.length
            ? [
                {
                  id: 'src',
                  label: 'Source documents (from entry)',
                  value: teamSourceDocs.map((d) => d.file.name).join(', '),
                },
              ]
            : []),
        ],
        body: undefined,
      },
    ];
  }, [
    organizationName,
    rawLabel,
    teamCompanyWebsite,
    industrySubvertical,
    teamLinkedUrls,
    teamSourceDocs,
    teamExtraNotes,
    entrySourcesCompleted,
    geography,
    headcountTotal,
    workspaceTeamSizeLabel,
    salesTeamStructure,
    sellCoreProduct,
    sellKeyFeatures,
    sellDealEconomics,
    sellCompetitors,
    processSalesMotion,
    processScriptsClosing,
    icpSummary,
    icpPrimaryBuyerRole,
    icpPrimaryBuyerCares,
    icpSecondaryPersonas,
    icpPainPoints,
    icpObjections,
    icpTriggerEvents,
    greatTopPerformer,
    greatKeyMetrics,
    greatNewHireFailure,
    greatWinStory,
    greatLossStory,
    cultureVoiceStyleIds,
    cultureVoiceStyleCustom,
    cultureCoreValues,
    cultureDayOnePride,
    cultureOffLimits,
    crmTouched,
    docTouched,
    docFile,
    startFinalReviewEdit,
  ]);

  const syncOnboardingDefaults = () => {
    setPath('team');
    setHatchEnabled(true);
    setTeamComparisonEnabled(false);
    setLeadAcquisitionMethods(['Outbound Prospecting']);
  };

  useEffect(() => {
    if (!initialized) {
      void initialize();
      return;
    }
    if (!user || user.is_anonymous) {
      setTeamFlowReady(false);
      router.replace(`/auth/login?redirect=${encodeURIComponent('/onboarding/team')}`);
      return;
    }
    syncOnboardingDefaults();
    void selectOnboardingPath('team').catch(() => {});

    const em = user.email ?? '';
    if (workspacePrimedForEmailRef.current !== em) {
      workspacePrimedForEmailRef.current = em;
      setIndustryTouched(false);
      const d = extractDomainFromEmail(em);
      if (!d) {
        setIsPersonal(true);
        setWorkDomain(null);
        setLookupStatus('ready');
      } else {
        const personal = isPersonalDomain(d);
        setIsPersonal(personal);
        setWorkDomain(personal ? null : d);
        if (!personal) {
          setDomainHelpPill(true);
          setTeamCompanyWebsite(`https://${d}`);
          setLookupStatus('loading');
          setTimeout(() => {
            const prev = useOnboardingStore.getState().organizationName.trim();
            if (!prev) setOrganizationName(companyGuessFromDomain(d));
            setLookupStatus('ready');
          }, 1200);
        } else {
          setDomainHelpPill(false);
          setLookupStatus('ready');
        }
      }
    }
    setTeamFlowReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zustand setters stable; gate on auth snapshot
  }, [initialized, initialize, user, router]);

  // ─── Complete CRM OAuth when provider redirects back here ──────────────────
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (typeof window === 'undefined') return;
      if (!window.location.pathname.startsWith('/onboarding/team')) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('callback') !== 'true') return;
      const code = params.get('code');
      const state = params.get('state');
      if (!code || !state) return;
      let provider = params.get('provider') as CRMProvider | null;
      if (!provider) provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null;
      if (!provider) return;
      const processedKey = `oauth_processed_${code}`;
      if (sessionStorage.getItem(processedKey)) {
        console.log('[onboarding/team] OAuth callback: already processed, skipping');
        return;
      }
      sessionStorage.setItem(processedKey, 'true');
      console.log('[onboarding/team] OAuth callback: starting completeOAuthFlow', { provider });
      setCrmOAuthBusy(true);
      setSubmitError(null);
      const token = await getToken();
      console.log('[onboarding/team] OAuth callback: got token', { hasToken: !!token });
      if (!token || cancelled) {
        sessionStorage.removeItem(processedKey);
        setCrmOAuthBusy(false);
        return;
      }
      try {
        await completeOAuthFlow(provider, code, state, token);
        if (cancelled) return;
        console.log('[onboarding/team] OAuth callback: completeOAuthFlow succeeded');
        try { sessionStorage.removeItem('sn_crm_oauth_next'); } catch { /* */ }
        clearReturnToForOAuthState(state);
        localStorage.removeItem('crm_oauth_provider');
        localStorage.removeItem('crm_oauth_state');
        await fetchConnections(token);
        setCrmTouched(true);
        setConnectionMethod('crm');
        setStep(7);
        try {
          sessionStorage.setItem('sn_onboarding_step', '7');
          sessionStorage.setItem('sn_onboarding_crm_touched', 'true');
        } catch { /* */ }
        console.log('[onboarding/team] OAuth callback: done, cleared URL params');
        window.history.replaceState({}, '', '/onboarding/team');
      } catch (e) {
        sessionStorage.removeItem(processedKey);
        console.error('[onboarding/team] CRM OAuth callback failed:', e);
        setSubmitError(e instanceof Error ? e.message : 'Could not finish CRM connection');
      } finally {
        if (!cancelled) {
          setCrmOAuthBusy(false);
          console.log('[onboarding/team] OAuth callback: crmOAuthBusy set to false');
        }
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [searchParams, getToken, completeOAuthFlow, fetchConnections, setConnectionMethod]);

  useEffect(() => {
    const crm = searchParams.get('crm');
    if (crm) {
      setCrmTouched(true);
      setConnectionMethod('crm');
      setStep(7);
      const next = new URLSearchParams(searchParams.toString());
      next.delete('crm');
      const q = next.toString();
      router.replace(q ? `/onboarding/team?${q}` : '/onboarding/team', { scroll: false });
    }
  }, [searchParams, router, setConnectionMethod]);

  useEffect(() => {
    if (step !== 0 || lookupStatus !== 'ready') return;
    if (industryTouched) { setIndustryInferBusy(false); return; }
    const org = debouncedOrg.trim();
    const site = debouncedWeb.trim();
    const industryContextLabel = buildIndustryContextLabel(org, isPersonal ? null : workDomain, site);
    if (!industryContextLabel && !org) return;
    const gen = ++industryInferGen.current;
    setIndustryInferBusy(true);
    const baseLabel = industryContextLabel || org;
    const orgPlaceholder = org || (workDomain ? companyGuessFromDomain(workDomain) : 'Company');
    const defaultPayload: Record<string, unknown> = {
      organization_name: orgPlaceholder,
      company_website: (() => { if (withUrlHost(site)) return withUrlHost(site); if (workDomain) return `https://${workDomain}`; return undefined; })(),
      industry_label: baseLabel,
      team_size: 1,
      what_selling: 'B2B sales',
      hatch_enabled: true,
    };
    (async () => {
      try {
        const hints = await fetchOnboardingCoachHints('team', defaultPayload);
        if (gen !== industryInferGen.current || industryTouchedRef.current) return;
        const textBlob = [String(defaultPayload.industry_label || ''), hints.headline, ...(hints.bullets || [])].join(' ').replace(/\s+/g, ' ').trim();
        let id = inferCanonicalIndustryIdFromPayload({ ...defaultPayload, industry_label: textBlob });
        if (!id) id = inferCanonicalIndustryIdFromPayload(defaultPayload);
        if (gen !== industryInferGen.current || industryTouchedRef.current) return;
        if (id) { setVerticalId(id); setCustomVertical(''); setIndustrySuggestTag('heuristic'); }
        else { setVerticalId(''); setIndustrySuggestTag(null); }
      } catch {
        if (gen !== industryInferGen.current || industryTouchedRef.current) return;
        const id = inferCanonicalIndustryIdFromPayload({ ...defaultPayload, industry_label: baseLabel });
        if (id) { setVerticalId(id); setCustomVertical(''); setIndustrySuggestTag('heuristic'); }
        else { setVerticalId(''); setIndustrySuggestTag(null); }
      } finally {
        if (gen === industryInferGen.current) setIndustryInferBusy(false);
      }
    })();
  }, [step, lookupStatus, debouncedOrg, debouncedWeb, workDomain, isPersonal, industryTouched]);

  const goBack = () => {
    setSubmitError(null);
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    if (step <= 0) {
      router.push('/onboarding');
      return;
    }
    setStep((s) => s - 1);
  };

  const handleBlockBack = () => {
    setSubmitError(null);
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    goBack();
  };

  const addTeamLinkedUrl = () => {
    const raw = teamUrlDraft.trim();
    if (!raw) return;
    const u = withUrlHost(raw);
    try {
      // eslint-disable-next-line no-new -- validate URL
      new URL(u);
    } catch {
      setSubmitError('Enter a valid URL (e.g. blog.example.com)');
      return;
    }
    setSubmitError(null);
    setTeamLinkedUrls((prev) => (prev.includes(u) ? prev : [...prev, u]));
    setTeamUrlDraft('');
  };

  const removeTeamLinkedUrl = (u: string) => {
    setTeamLinkedUrls((prev) => prev.filter((x) => x !== u));
  };

  const addTeamDocFiles = (files: FileList | null) => {
    setTeamSourceDocError(null);
    if (!files?.length) return;
    const additions: { id: string; file: File }[] = [];
    for (const f of Array.from(files)) {
      if (!/\.(pdf|docx)$/i.test(f.name)) {
        setTeamSourceDocError('Use PDF or DOCX only');
        continue;
      }
      additions.push({ id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`, file: f });
    }
    if (additions.length) setTeamSourceDocs((prev) => [...prev, ...additions]);
  };

  const removeTeamDocFile = (id: string) => {
    setTeamSourceDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const onTeamCreateContinue = async () => {
    setSubmitError(null);
    if (returnToFinalReview) {
      const companyFieldOk =
        (companyWizardIndex === 0 &&
          hasCompanySourcesInput({
            website: teamCompanyWebsite,
            linkedUrls: teamLinkedUrls,
            docCount: teamSourceDocs.length,
            notes: teamExtraNotes,
          })) ||
        (companyWizardIndex === 1 && organizationName.trim().length >= 2) ||
        (companyWizardIndex === 2 &&
          !!verticalId &&
          rawLabel.length >= 2 &&
          !(verticalId === 'other' && customVertical.trim().length < 2)) ||
        (companyWizardIndex === 3 && industrySubvertical.trim().length >= 2);
      if (!companyFieldOk) {
        setSubmitError(teamCreateSubmitDisabledHint ?? 'Complete this field before saving.');
        return;
      }
      setTeamStep0ProfileBusy(true);
      try {
        const site = withUrlHost(teamCompanyWebsite).trim();
        await saveTeamOnboardingDraft({
          company_identity: {
            organization_name: organizationName.trim(),
            industry_vertical_id: verticalId,
            industry_subvertical: industrySubvertical.trim(),
            company_website: site,
            linked_urls: [...teamLinkedUrls],
            context_notes: teamExtraNotes.trim(),
            ...(verticalId === 'other' ? { custom_industry: customVertical.trim() } : {}),
          },
          flow_progress: {
            team_flow_step: TEAM_FINAL_REVIEW_STEP,
            company_wizard_index: companyWizardIndex,
            company_wizard_schema_version: COMPANY_WIZARD_SCHEMA_VERSION,
          },
        });
        exitToFinalReview();
      } catch (e) {
        setSubmitError(e instanceof Error ? e.message : 'Could not save. Try again.');
      } finally {
        setTeamStep0ProfileBusy(false);
      }
      return;
    }
    if (!canSubmitTeamCreate) {
      setSubmitError(teamCreateSubmitDisabledHint ?? 'Complete all company profile fields.');
      return;
    }
    const resolved = resolveTeamSizeFromPickerState(teamSizeSeg, teamSizeCustom) ?? 10;
    setTeamStep0ProfileBusy(true);
    try {
      let mergedSell = whatSellingLocal.trim();
      let mergedNotes = teamExtraNotes.trim();

      const alreadyAnalyzed =
        draftEnrichment?.sources_analyzed === true && isRecord(draftEnrichment.ai_analysis);

      const site = withUrlHost(teamCompanyWebsite).trim();
      const resolvedCompanyStage =
        companyStage === 'Other'
          ? companyStageOther.trim() || 'Other'
          : companyStage.trim();
      const productDescription = [
        industrySubvertical.trim() && `Market niche: ${industrySubvertical.trim()}`,
        rawLabel && `Industry: ${rawLabel}`,
        mergedSell && `Pitch: ${mergedSell}`,
        mergedNotes && `Notes: ${mergedNotes}`,
        resolvedCompanyStage && `Stage: ${resolvedCompanyStage}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      let analyzeData: OnboardingAnalyzeSourcesResult | null = null;
      let documentExcerpts: { filename: string; excerpt: string; char_count: number }[] = [];
      let scrapedUrlExcerpts: OnboardingAnalyzeSourcesResult['scraped_url_excerpts'] = [];

      if (!alreadyAnalyzed) {
        const analysis = await runOnboardingSourceAnalysis({
          website: site,
          linkedUrls: teamLinkedUrls,
          docFiles: teamSourceDocs,
          extraNotes: [productDescription, mergedNotes].filter(Boolean).join('\n\n'),
          companyName: organizationName.trim(),
        });
        if (!analysis.ok) {
          setSubmitError(analysis.errorMessage ?? 'Could not read an uploaded document.');
          return;
        }
        documentExcerpts = (analysis.enrichment.document_excerpts as typeof documentExcerpts) ?? [];
        scrapedUrlExcerpts = (analysis.enrichment.scraped_url_excerpts as typeof scrapedUrlExcerpts) ?? [];
        analyzeData = analysis.analyzeData;
        if (analyzeData) {
          const pitch = [analyzeData.core_value_proposition, analyzeData.company_description]
            .filter(Boolean)
            .join(' — ');
          const icp = [analyzeData.icp_description, (analyzeData.prospect_roles || []).join(', ')]
            .filter(Boolean)
            .join('\n');
          if (pitch) {
            mergedSell = mergedSell
              ? `${mergedSell}\n\n— From your website & documents —\n${pitch}`.slice(0, 7800)
              : pitch.slice(0, 7800);
          }
          if (icp) {
            mergedNotes = mergedNotes
              ? `${mergedNotes}\n\n— ICP —\n${icp}`.slice(0, 8000)
              : `— ICP —\n${icp}`.slice(0, 8000);
          }
          setWhatSellingLocal(mergedSell);
          setTeamExtraNotes(mergedNotes);
        } else if (analysis.errorMessage) {
          console.warn('[onTeamCreateContinue] analyze-sources', analysis.errorMessage);
        }
      } else if (isRecord(draftEnrichment?.ai_analysis)) {
        analyzeData = draftEnrichment!.ai_analysis as unknown as OnboardingAnalyzeSourcesResult;
        documentExcerpts = Array.isArray(draftEnrichment?.document_excerpts)
          ? (draftEnrichment!.document_excerpts as typeof documentExcerpts)
          : [];
        scrapedUrlExcerpts = Array.isArray(draftEnrichment?.scraped_url_excerpts)
          ? (draftEnrichment!.scraped_url_excerpts as typeof scrapedUrlExcerpts)
          : [];
      }

      const company_identity: Record<string, unknown> = {
        organization_name: organizationName.trim(),
        industry_vertical_id: verticalId,
        industry_subvertical: industrySubvertical.trim(),
        ...(companyStage
          ? {
              company_stage:
                companyStage === 'Other'
                  ? companyStageOther.trim() || 'Other'
                  : companyStage.trim(),
              company_stage_preset: companyStage,
              company_stage_custom: companyStage === 'Other' ? companyStageOther.trim() : '',
            }
          : {}),
        linked_urls: [...teamLinkedUrls],
        context_notes: mergedNotes,
        company_website: site,
        source_document_names: teamSourceDocs.map((d) => d.file.name),
        ...(verticalId === 'other' ? { custom_industry: customVertical.trim() } : {}),
      };

      const enrichment: Record<string, unknown> = {
        document_excerpts: documentExcerpts,
        scraped_url_excerpts: scrapedUrlExcerpts ?? [],
        merged_pitch_for_store: mergedSell.trim(),
        merged_context_notes: mergedNotes.trim(),
        sources_analyzed: alreadyAnalyzed || !!analyzeData,
      };
      if (analyzeData) {
        enrichment.ai_analysis = alreadyAnalyzed
          ? draftEnrichment!.ai_analysis
          : serializeAnalyzeForDraft(analyzeData);
      }
      setDraftEnrichment(enrichment);

      try {
        await saveTeamOnboardingDraft({
          company_identity,
          enrichment,
          flow_progress: {
            team_flow_step: 1,
            company_wizard_index: companyWizardIndex,
            company_wizard_schema_version: COMPANY_WIZARD_SCHEMA_VERSION,
            team_structure_wizard_index: 0,
            icp_wizard_index: 0,
          },
        });
      } catch (e) {
        setSubmitError(e instanceof Error ? e.message : 'Could not save your answers. Check your connection and try again.');
        return;
      }

      setIndustry(rawLabel);
      setWhatSelling(mergedSell.trim());
      setTeamSize(resolved);
      if (returnToFinalReview) {
        exitToFinalReview();
        return;
      }
      setStep(1);
    } finally {
      setTeamStep0ProfileBusy(false);
    }
  };

  const onBlockTeamContinue = async () => {
    setSubmitError(null);
    if (!returnToFinalReview && !blockTeamGate.canSubmit) {
      setSubmitError(blockTeamGate.hint ?? 'Complete all fields in this step.');
      return;
    }
    const sales_team_block: Record<string, unknown> = {
      geography_markets: geography.trim(),
      headcount_total: headcountTotal.trim(),
      onboarding_team_size: onboardingTeamCount.trim(),
      team_structure: salesTeamStructure.trim(),
    };
    setBlockTeamBusy(true);
    try {
      await saveTeamOnboardingDraft({
        sales_team_block,
        flow_progress: {
          team_flow_step: 2,
          team_structure_wizard_index: teamStructureWizardIndex,
          company_wizard_index: companyWizardIndex,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlockTeamBusy(false);
    }
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(2);
  };

  const onBlock3Continue = async () => {
    setSubmitError(null);
    if (!returnToFinalReview && !canSubmitBlock3) {
      setSubmitError('Complete all fields in this step before continuing.');
      return;
    }
    const icp_block: Record<string, unknown> = {
      ideal_customer_profile: icpSummary.trim(),
      primary_buyer_role: icpPrimaryBuyerRole.trim(),
      primary_buyer_first_call_priorities: icpPrimaryBuyerCares.trim(),
      primary_buyer_persona: formatPrimaryBuyerPersona(icpPrimaryBuyerRole, icpPrimaryBuyerCares),
      secondary_personas: icpSecondaryPersonas.trim(),
      pain_points: icpPainPoints.trim(),
      common_objections: icpObjections.trim(),
      trigger_events: icpTriggerEvents.trim(),
    };
    setBlock3Busy(true);
    try {
        await saveTeamOnboardingDraft({
        icp_block,
        flow_progress: {
          team_flow_step: 3,
          icp_wizard_index: icpWizardIndex,
          company_wizard_index: companyWizardIndex,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlock3Busy(false);
    }
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(3);
  };

  const onBlock2Continue = async () => {
    setSubmitError(null);
    if (!returnToFinalReview && !canSubmitBlock2) {
      setSubmitError('Complete all fields in this step before continuing.');
      return;
    }
    const pitch = pitchFromCoreOffer(sellCoreProduct) || whatSellingLocal.trim();
    const what_you_sell_block: Record<string, unknown> = {
      one_line_pitch: pitch,
      core_product_service: sellCoreProduct.trim(),
      key_features_or_differentiators: sellKeyFeatures.trim(),
      top_competitors: sellCompetitors.trim(),
      ...(sellDealEconomics.trim() ? { deal_economics: sellDealEconomics.trim() } : {}),
      ...(sellPricingModel ? { pricing_model: sellPricingModel } : {}),
      ...(sellPricingModel === 'other' && sellPricingModelCustom.trim()
        ? { pricing_model_custom: sellPricingModelCustom.trim() }
        : {}),
      ...(sellAcvRange.trim() ? { acv_deal_size: sellAcvRange.trim() } : {}),
      ...(sellSalesCycle.trim() ? { sales_cycle_length: sellSalesCycle.trim() } : {}),
    };
    setBlock2Busy(true);
    try {
      await saveTeamOnboardingDraft({
        what_you_sell_block,
        flow_progress: {
          team_flow_step: 3,
          sell_wizard_index: sellWizardIndex,
          icp_wizard_index: icpWizardIndex,
          company_wizard_index: companyWizardIndex,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlock2Busy(false);
    }
    setWhatSellingLocal(pitch);
    setWhatSelling(pitch);
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(4);
  };

  const onBlockProcessContinue = async () => {
    setSubmitError(null);
    if (!returnToFinalReview && !blockProcessGate.canSubmit) {
      setSubmitError(blockProcessGate.hint ?? 'Complete all fields in this step.');
      return;
    }
    const sales_process_block: Record<string, unknown> = {
      sales_motion: processSalesMotion.trim(),
      scripts_and_closing: processScriptsClosing.trim(),
    };
    setBlockProcessBusy(true);
    try {
      await saveTeamOnboardingDraft({
        sales_process_block,
        flow_progress: {
          team_flow_step: 4,
          process_wizard_index: processWizardIndex,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlockProcessBusy(false);
    }
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(5);
  };

  const onBlock4Continue = async () => {
    setSubmitError(null);
    if (!returnToFinalReview && !canSubmitBlock4) {
      setSubmitError('Complete all required fields in this step before continuing.');
      return;
    }
    const great_looks_block: Record<string, unknown> = {
      top_performer_description: greatTopPerformer.trim(),
      key_metrics: greatKeyMetrics.trim(),
      new_hire_failure_reasons: greatNewHireFailure.trim(),
      win_story_example: greatWinStory.trim(),
      loss_story_example: greatLossStory.trim(),
    };
    setBlock4Busy(true);
    try {
      await saveTeamOnboardingDraft({
        great_looks_block,
        flow_progress: {
          team_flow_step: 5,
          great_wizard_index: greatWizardIndex,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlock4Busy(false);
    }
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(6);
  };

  const onBlock4Skip = async () => {
    setSubmitError(null);
    setBlock4Busy(true);
    try {
      await saveTeamOnboardingDraft({
        great_looks_block: { skipped: true },
        flow_progress: {
          team_flow_step: 5,
          great_wizard_index: 0,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlock4Busy(false);
    }
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(6);
  };

  const onBlock5Continue = async () => {
    setSubmitError(null);
    if (!returnToFinalReview && !canSubmitBlock5) {
      setSubmitError('Complete all fields in this step before continuing.');
      return;
    }
    const culture_block: Record<string, unknown> = {
      ...buildVoiceStylePersistence(cultureVoiceStyleIds, cultureVoiceStyleCustom),
      core_values: cultureCoreValues.trim(),
      day_one_pride: cultureDayOnePride.trim(),
      off_limits: cultureOffLimits.trim(),
    };
    setBlock5Busy(true);
    try {
      await saveTeamOnboardingDraft({
        culture_block,
        flow_progress: {
          team_flow_step: 6,
          culture_wizard_index: cultureWizardIndex,
        },
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not save this step. Try again.');
      return;
    } finally {
      setBlock5Busy(false);
    }
    if (returnToFinalReview) {
      exitToFinalReview();
      return;
    }
    setStep(7);
  };

  const onConnectCrm = async () => {
    const token = await getToken();
    if (!token) { setSubmitError('Sign in required'); return; }
    setCrmOAuthBusy(true);
    setSubmitError(null);
    try {
      const returnTo = '/onboarding/team';
      if (typeof window !== 'undefined') window.sessionStorage.setItem('sn_crm_oauth_next', returnTo);
      await startOAuthFlow('hubspot' as CRMProvider, token, { returnTo });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not start CRM connect');
    } finally {
      setCrmOAuthBusy(false);
    }
  };

  const onPickFile = (f: File | null) => {
    setDocError(null);
    if (!f) return;
    const ok = /\.(pdf|docx)$/i.test(f.name);
    if (!ok) { setDocError('Use a PDF or DOCX file'); return; }
    setDocFile(f);
    setDocTouched(true);
  };

  const redirectAfterTeamFinish = async (reason: string, path: string) => {
    console.log('[runFinish] redirecting to', path, '— reason:', reason);
    try {
      router.push(path);
    } catch (e) {
      console.error('[runFinish] router.push failed', e);
      if (typeof window !== 'undefined') window.location.assign(path);
    }
  };

  const runFinish = async (
    fromSkip: boolean,
    opts?: { closingNotes?: string; closingFile?: File | null },
  ) => {
    console.log('[runFinish] called', {
      fromSkip,
      crmTouched,
      crmOAuthBusy,
      inFlight: completeTeamInFlightRef.current,
      apiAlreadySucceeded: teamCompleteApiSucceededRef.current,
    });

    if (completeTeamInFlightRef.current) {
      console.log('[runFinish] BLOCKED — already in flight');
      return;
    }
    completeTeamInFlightRef.current = true;
    setFinishingTeamSetup(true);
    setSubmitError(null);

    const st0 = useOnboardingStore.getState();
    st0.setHatchEnabled(true);
    st0.setConnectionMethod(crmTouched && !fromSkip ? 'crm' : 'manual');

    console.log('[runFinish] store snapshot', {
      org: useOnboardingStore.getState().organizationName,
      industry: useOnboardingStore.getState().industry,
      whatSelling: useOnboardingStore.getState().whatSelling,
      teamSize: useOnboardingStore.getState().teamSize,
      teamCompanyWebsite: useOnboardingStore.getState().teamCompanyWebsite,
    });

    try {
      if (teamCompleteApiSucceededRef.current) {
        console.log('[runFinish] SKIP API — already succeeded this session, pushing to /hatch/dashboard');
        router.push('/hatch/dashboard');
        return;
      }

      const latest = useOnboardingStore.getState();
      let ws = (latest.whatSelling || whatSellingLocal).trim() || 'Product or service (to be refined)';
      const notes = teamExtraNotes.trim();
      if (notes) ws = `${ws}\n\n---\nContext:\n${notes}`;
      const closing = (opts?.closingNotes ?? '').trim();
      if (closing) ws = `${ws}\n\n---\nFinal session notes\n${closing}`;
      if (teamLinkedUrls.length) {
        const urlLines = teamLinkedUrls.map((u) => withUrlHost(u).trim()).filter(Boolean).join('\n');
        ws = `${ws}\n\n---\nRelated URLs:\n${urlLines}`;
      }

      const what_you_sell_block = compactWhatYouSellBlockForPayload({
        coreProduct: sellCoreProduct,
        keyFeatures: sellKeyFeatures,
        dealEconomics: sellDealEconomics,
        competitors: sellCompetitors,
        pricingModel: sellPricingModel,
        pricingModelCustom: sellPricingModelCustom,
        acvRange: sellAcvRange,
        salesCycle: sellSalesCycle,
      });
      if (what_you_sell_block) {
        ws = `${ws}\n\n---\nWhat you sell (detail)\n${whatYouSellBlockToNarrative(what_you_sell_block)}`;
      }
      const icp_block = compactIcpBlockForPayload({
        summary: icpSummary,
        buyerRole: icpPrimaryBuyerRole,
        buyerCares: icpPrimaryBuyerCares,
        secondary: icpSecondaryPersonas,
        pains: icpPainPoints,
        objections: icpObjections,
        triggers: icpTriggerEvents,
      });
      if (icp_block) {
        ws = `${ws}\n\n---\nBuyers & ICP\n${icpBlockToNarrative(icp_block)}`;
      }
      const sales_team_block: Record<string, unknown> = {
        geography_markets: geography.trim(),
        headcount_total: headcountTotal.trim(),
        onboarding_team_size: onboardingTeamCount.trim(),
        team_structure: salesTeamStructure.trim(),
      };
      if (Object.values(sales_team_block).some((v) => String(v).trim())) {
        ws = `${ws}\n\n---\nSales team\nGeography: ${sales_team_block.geography_markets}\nHeadcount: ${sales_team_block.headcount_total}\nTeam size: ${sales_team_block.onboarding_team_size}\nStructure: ${sales_team_block.team_structure}`;
      }
      const sales_process_block: Record<string, unknown> = {
        sales_motion: processSalesMotion.trim(),
        scripts_and_closing: processScriptsClosing.trim(),
      };
      if (Object.values(sales_process_block).some((v) => String(v).trim())) {
        ws = `${ws}\n\n---\nSales process\nMotion: ${sales_process_block.sales_motion}\nScripts: ${sales_process_block.scripts_and_closing}`;
      }
      const great_looks_block: Record<string, unknown> = {
        top_performer_description: greatTopPerformer.trim(),
        key_metrics: greatKeyMetrics.trim(),
        new_hire_failure_reasons: greatNewHireFailure.trim(),
        win_story_example: greatWinStory.trim(),
        loss_story_example: greatLossStory.trim(),
      };
      ws = `${ws}\n\n---\nWhat "great" looks like\n${greatLooksBlockToNarrative(great_looks_block)}`;
      const culture_block: Record<string, unknown> = {
        ...buildVoiceStylePersistence(cultureVoiceStyleIds, cultureVoiceStyleCustom),
        core_values: cultureCoreValues.trim(),
        day_one_pride: cultureDayOnePride.trim(),
        off_limits: cultureOffLimits.trim(),
      };
      ws = `${ws}\n\n---\nCulture & communication\n${cultureBlockToNarrative(culture_block)}`;

      const addendaLines = finalReviewAddenda
        .map((a, i) => {
          const t = a.trim();
          if (!t) return '';
          const title = finalReviewSections[i]?.title ?? `Section ${i + 1}`;
          return `${title}:\n${t}`;
        })
        .filter(Boolean);
      if (addendaLines.length) {
        ws = `${ws}\n\n---\nReview clarifications\n${addendaLines.join('\n\n')}`;
      }

      const ind = (latest.industry || '').trim() || rawLabel;
      const size =
        latest.teamSize ?? resolveTeamSizeFromPickerState(teamSizeSeg, teamSizeCustom) ?? 10;
      const org = (latest.organizationName || '').trim();
      const storedWeb = (latest.teamCompanyWebsite || '').trim();
      const primarySite =
        withUrlHost(storedWeb).trim() || (teamLinkedUrls[0] ? withUrlHost(teamLinkedUrls[0]).trim() : '');

      console.log('[runFinish] payload values', { org, ind, ws, size });

      if (org.length < 2) {
        console.error('[runFinish] SKIP API — organization_name too short', { org });
        router.push('/hatch/dashboard');
        return;
      }
      if (!ind) {
        console.error('[runFinish] SKIP API — industry missing');
        router.push('/hatch/dashboard');
        return;
      }

      const company_identity: Record<string, unknown> = {
        industry_vertical_id: verticalId,
        industry_subvertical: industrySubvertical.trim(),
        company_stage:
          companyStage === 'Other'
            ? companyStageOther.trim() || 'Other'
            : companyStage.trim(),
        company_stage_preset: companyStage,
        company_stage_custom: companyStage === 'Other' ? companyStageOther.trim() : '',
        linked_urls: [...teamLinkedUrls],
        context_notes: teamExtraNotes.trim(),
        company_website: withUrlHost(storedWeb).trim() || undefined,
        source_document_names: teamSourceDocs.map((d) => d.file.name),
        ...(verticalId === 'other' ? { custom_industry: customVertical.trim() } : {}),
      };

      const payload = {
        organization_name: org,
        industry: ind,
        what_selling: ws,
        team_size: size,
        lead_acquisition_methods: ['Outbound Prospecting' as const],
        connection_method: (crmTouched && !fromSkip ? 'crm' : 'manual') as 'crm' | 'manual' | 'email',
        team_comparison_enabled: false,
        hatch_enabled: true,
        ...(() => (primarySite ? { company_website: primarySite } : {}))(),
        company_identity,
        ...(what_you_sell_block ? { what_you_sell_block } : {}),
        sales_team_block,
        ...(icp_block ? { icp_block } : {}),
        sales_process_block,
        great_looks_block,
        culture_block,
        ...(closing ? { onboarding_closing_notes: closing.slice(0, 8000) } : {}),
      };

      console.log('[runFinish] calling completeTeamOnboarding with payload', payload);

      let finishPath = '/companydna';
      try {
        const result = await completeTeamOnboarding(payload);
        console.log('[runFinish] completeTeamOnboarding SUCCEEDED', { result });
        teamCompleteApiSucceededRef.current = true;
        try {
          sessionStorage.removeItem('sn_team_resume_dismissed');
        } catch {
          /* ignore */
        }
        finishPath = teamCompleteRedirectPath(result);
        if (
          finishPath === '/hatch/dashboard' ||
          finishPath === '/home' ||
          finishPath === '/workspace' ||
          finishPath === '/companydna'
        ) {
          finishPath = '/library/create?cohort=new_hire&from=onboarding';
        }
        try { useOnboardingStore.getState().reset(); } catch { /* */ }
      } catch (e) {
        console.error('[runFinish] completeTeamOnboarding FAILED', e);
        setSubmitError('Could not complete setup. Please try again.');
        return;
      }

      if (teamCompleteApiSucceededRef.current) {
        for (const row of teamSourceDocs) {
          void uploadCompanyDocument(row.file).then(({ error: upErr }) => {
            if (upErr) console.warn('Document upload after onboarding', upErr);
          });
        }
        if (docFile) {
          void uploadCompanyDocument(docFile).then(({ error: upErr }) => {
            if (upErr) console.warn('Document upload after onboarding', upErr);
          });
        }
        const cf = opts?.closingFile;
        if (cf) {
          void uploadCompanyDocument(cf).then(({ error: upErr }) => {
            if (upErr) console.warn('Closing document upload after onboarding', upErr);
          });
        }
      }

      await redirectAfterTeamFinish('api-settled-ok', withCompanyDnaReadyQuery(finishPath));
    } catch (outer) {
      console.error('[runFinish] top-level error', outer);
      router.push('/hatch/dashboard');
    } finally {
      completeTeamInFlightRef.current = false;
      setFinishingTeamSetup(false);
      console.log('[runFinish] done — inFlight reset to false');
    }
  };

  const onSkipIntegrations = () => {
    setConnectionMethod('manual');
    setSubmitError(null);
    if (returnToFinalReview) exitToFinalReview();
    else setStep(TEAM_FINAL_REVIEW_STEP);
  };

  const teamBootLoading = !initialized || !teamFlowReady || teamResumeUi === 'checking';
  const teamBootProgress = useSimulatedProgress(teamBootLoading);
  const teamBootLabel =
    teamBootProgress < 35
      ? 'Verifying your session'
      : teamBootProgress < 65
        ? 'Loading saved progress'
        : 'Preparing team workspace';

  if (teamBootLoading) {
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <ProgressLoadingState
          title="Loading team setup…"
          label={teamBootLabel}
          pct={teamBootProgress}
          className="min-h-0 flex-1"
        />
      </div>
    );
  }

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      {teamResumeUi === 'prompt' ? (
        <div
          className="fixed inset-0 z-[25] flex items-center justify-center bg-black/55 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-onboarding-resume-title"
        >
          <Card className="w-full max-w-md overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] shadow-xl">
            <CardHeader className="space-y-2 p-6 sm:p-7">
              <CardTitle id="team-onboarding-resume-title" className="text-xl font-semibold text-black dark:text-[color:var(--t1)]">
                Welcome back
              </CardTitle>
              <CardDescription className="text-[15px] leading-relaxed text-[color:var(--t2)]">
                Continue your team setup where you left off. Your answers are saved to your profile.
              </CardDescription>
            </CardHeader>
            <div className="flex flex-col gap-3 border-t border-[color:var(--line)] bg-[color:var(--s2)]/40 px-6 py-5 sm:px-7">
              <Button type="button" className={onbPrimaryCta} onClick={() => applyTeamDraft()}>
                Continue setup
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      <StepProgress step={step} />

      <div
        className={
          step >= 0 && step <= 4 ? contentWrapFixed : contentWrapScroll
        }
      >
        <>
          {step === 0 && (
            <div className={cn('flex min-h-0 w-full flex-1 flex-col overflow-y-auto text-left', stepAnim)} key="p0-create-dna">
              {lookupStatus === 'idle' || (lookupStatus === 'loading' && workDomain && !isPersonal) ? (
                <div className="flex flex-col items-center gap-3 py-16 text-center">
                  <Loader2 className="h-7 w-7 shrink-0 animate-spin text-[color:var(--t3)]" aria-hidden />
                  <p className="text-sm text-[color:var(--t2)]">
                    {lookupStatus === 'loading' && workDomain ? `Looking up ${workDomain}…` : 'Preparing your company form…'}
                  </p>
                </div>
              ) : lookupStatus === 'ready' ? (
                <>
                  {submitError ? (
                    <Alert variant="destructive" className="mb-4 border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                      <AlertDescription>{submitError}</AlertDescription>
                    </Alert>
                  ) : null}
                  <CompanyDnaCreateScreen
                    layout="embedded"
                    websiteRequired
                    hideTeamSize
                    sourcesCollectedExternally={entrySourcesCompleted || Boolean(teamCompanyWebsite.trim())}
                    industrySuggestTag={industrySuggestTag}
                    submitButtonLabel={
                      returnToFinalReview ? 'Save and return to review' : 'Create Identification'
                    }
                    returnToFinalReview={returnToFinalReview}
                    onBack={handleBlockBack}
                    organizationName={organizationName}
                    onOrganizationNameChange={setOrganizationName}
                    industryOptions={INDUSTRY_PILL_OPTIONS}
                    verticalId={verticalId}
                    onVerticalChange={(id) => {
                      setIndustryTouched(true);
                      setIndustrySuggestTag(null);
                      setVerticalId(id);
                      if (id !== 'other') setCustomVertical('');
                      setShowAddIndustry(id === 'other');
                    }}
                    customVertical={customVertical}
                    onCustomVerticalChange={setCustomVertical}
                    showAddIndustry={showAddIndustry}
                    onShowAddIndustry={() => setShowAddIndustry(true)}
                    teamSizeSeg={teamSizeSeg}
                    onTeamSizeSeg={(id) => {
                      setTeamSizeSeg(id);
                      setTeamSizeCustom('');
                    }}
                    teamSizeCustom={teamSizeCustom}
                    onTeamSizeCustom={setTeamSizeCustom}
                    whatSelling={whatSellingLocal}
                    onWhatSellingChange={setWhatSellingLocal}
                    primaryUrl={teamCompanyWebsite}
                    onPrimaryUrlChange={setTeamCompanyWebsite}
                    linkedUrls={teamLinkedUrls}
                    urlDraft={teamUrlDraft}
                    onUrlDraftChange={setTeamUrlDraft}
                    onAddLinkedUrl={addTeamLinkedUrl}
                    onRemoveLinkedUrl={removeTeamLinkedUrl}
                    docFiles={teamSourceDocs}
                    docUploadError={teamSourceDocError}
                    fileInputRef={teamSourcesFileRef}
                    onAddDocFiles={addTeamDocFiles}
                    onRemoveDocFile={removeTeamDocFile}
                    extraNotes={teamExtraNotes}
                    onExtraNotesChange={setTeamExtraNotes}
                    industrySubvertical={industrySubvertical}
                    onIndustrySubverticalChange={setIndustrySubvertical}
                    companyStage={companyStage}
                    onCompanyStageChange={setCompanyStage}
                    companyStageOther={companyStageOther}
                    onCompanyStageOtherChange={setCompanyStageOther}
                    geography={geography}
                    onGeographyChange={setGeography}
                    headcountTotal={headcountTotal}
                    onHeadcountTotalChange={setHeadcountTotal}
                    onboardingTeamCount={onboardingTeamCount}
                    onOnboardingTeamCountChange={setOnboardingTeamCount}
                    busy={teamStep0ProfileBusy}
                    canSubmit={canSubmitTeamCreate}
                    submitDisabledHint={teamCreateSubmitDisabledHint}
                    onSubmit={onTeamCreateContinue}
                    embeddedWizardIndex={companyWizardIndex}
                    onEmbeddedWizardIndexChange={setCompanyWizardIndex}
                    draftSyncVersion={draftSyncVersion}
                    suggestionContext={suggestionContext}
                    onSourcesAnalyzed={handleSourcesAnalyzed}
                  />
                </>
              ) : null}
            </div>
          )}

          {step === 1 && (
            <div
              className={cn(
                'flex min-h-0 w-full flex-1 flex-col items-stretch overflow-hidden pt-1 sm:pt-2',
                stepAnim,
              )}
              key="p1-team-structure"
            >
              {submitError ? (
                <Alert variant="destructive" className="mb-4 w-full border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamSalesTeamStructureStep
                geography={geography}
                onGeographyChange={setGeography}
                headcount={headcountTotal}
                onHeadcountChange={setHeadcountTotal}
                structure={salesTeamStructure}
                onStructureChange={setSalesTeamStructure}
                workspaceTeamSizeLabel={workspaceTeamSizeLabel}
                suggestionContext={suggestionContext}
                returnToFinalReview={returnToFinalReview}
                onBack={handleBlockBack}
                onContinue={() => void onBlockTeamContinue()}
                busy={blockTeamBusy}
                canSubmit={returnToFinalReview || blockTeamGate.canSubmit}
                submitDisabledHint={blockTeamSubmitDisabledHint}
                controlledWizardIndex={teamStructureWizardIndex}
                onWizardIndexChange={setTeamStructureWizardIndex}
              />
            </div>
          )}

          {step === 2 && (
            <div
              className={cn(
                'flex min-h-0 w-full flex-1 flex-col items-stretch overflow-hidden pt-1 sm:pt-2',
                stepAnim,
              )}
              key="p2-icp"
            >
              {submitError ? (
                <Alert variant="destructive" className="mb-4 w-full border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamIcpStep
                icpSummary={icpSummary}
                onIcpSummaryChange={setIcpSummary}
                primaryBuyerRole={icpPrimaryBuyerRole}
                onPrimaryBuyerRoleChange={setIcpPrimaryBuyerRole}
                primaryBuyerCares={icpPrimaryBuyerCares}
                onPrimaryBuyerCaresChange={setIcpPrimaryBuyerCares}
                secondaryPersonas={icpSecondaryPersonas}
                onSecondaryPersonasChange={setIcpSecondaryPersonas}
                painPoints={icpPainPoints}
                onPainPointsChange={setIcpPainPoints}
                objections={icpObjections}
                onObjectionsChange={setIcpObjections}
                triggerEvents={icpTriggerEvents}
                onTriggerEventsChange={setIcpTriggerEvents}
                suggestionContext={suggestionContext}
                returnToFinalReview={returnToFinalReview}
                onBack={handleBlockBack}
                onContinue={() => void onBlock3Continue()}
                busy={block3Busy}
                canSubmit={returnToFinalReview || canSubmitBlock3}
                submitDisabledHint={block3SubmitDisabledHint}
                docFiles={teamSourceDocs}
                docUploadError={teamSourceDocError}
                onAddDocFiles={addTeamDocFiles}
                onRemoveDocFile={removeTeamDocFile}
                controlledWizardIndex={icpWizardIndex}
                onWizardIndexChange={setIcpWizardIndex}
              />
            </div>
          )}

          {step === 3 && (
            <div
              className={cn(
                'flex min-h-0 w-full flex-1 flex-col items-stretch overflow-hidden pt-1 sm:pt-2',
                stepAnim,
              )}
              key="p3-products"
            >
              {submitError ? (
                <Alert variant="destructive" className="mb-4 w-full border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamWhatYouSellStep
                coreProduct={sellCoreProduct}
                onCoreProductChange={handleSellCoreProductChange}
                keyFeatures={sellKeyFeatures}
                onKeyFeaturesChange={setSellKeyFeatures}
                dealEconomics={sellDealEconomics}
                onDealEconomicsChange={setSellDealEconomics}
                competitors={sellCompetitors}
                onCompetitorsChange={setSellCompetitors}
                suggestionContext={suggestionContext}
                returnToFinalReview={returnToFinalReview}
                onBack={handleBlockBack}
                onContinue={() => void onBlock2Continue()}
                busy={block2Busy}
                canSubmit={returnToFinalReview || canSubmitBlock2}
                submitDisabledHint={block2SubmitDisabledHint}
                docFiles={teamSourceDocs}
                docUploadError={teamSourceDocError}
                onAddDocFiles={addTeamDocFiles}
                onRemoveDocFile={removeTeamDocFile}
                controlledWizardIndex={sellWizardIndex}
                onWizardIndexChange={setSellWizardIndex}
              />
            </div>
          )}

          {step === 4 && (
            <div
              className={cn(
                'flex min-h-0 w-full flex-1 flex-col items-stretch overflow-hidden pt-1 sm:pt-2',
                stepAnim,
              )}
              key="p4-process"
            >
              {submitError ? (
                <Alert variant="destructive" className="mb-4 w-full border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamSalesProcessStep
                salesMotion={processSalesMotion}
                onSalesMotionChange={setProcessSalesMotion}
                acvRange={sellAcvRange}
                onAcvRangeChange={setSellAcvRange}
                salesCycle={sellSalesCycle}
                onSalesCycleChange={setSellSalesCycle}
                scriptsClosing={processScriptsClosing}
                onScriptsClosingChange={setProcessScriptsClosing}
                suggestionContext={suggestionContext}
                returnToFinalReview={returnToFinalReview}
                onBack={handleBlockBack}
                onContinue={() => void onBlockProcessContinue()}
                busy={blockProcessBusy}
                canSubmit={returnToFinalReview || blockProcessGate.canSubmit}
                submitDisabledHint={blockProcessSubmitDisabledHint}
                controlledWizardIndex={processWizardIndex}
                onWizardIndexChange={setProcessWizardIndex}
              />
            </div>
          )}

          {step === 5 && (
            <div
              className={cn(
                'flex min-h-0 w-full flex-1 flex-col items-stretch overflow-hidden pt-1 sm:pt-2',
                stepAnim,
              )}
              key="p5-training"
            >
              {submitError ? (
                <Alert variant="destructive" className="mb-4 w-full border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamGreatLooksStep
                topPerformer={greatTopPerformer}
                onTopPerformerChange={setGreatTopPerformer}
                keyMetrics={greatKeyMetrics}
                onKeyMetricsChange={setGreatKeyMetrics}
                newHireFailure={greatNewHireFailure}
                onNewHireFailureChange={setGreatNewHireFailure}
                winStory={greatWinStory}
                onWinStoryChange={setGreatWinStory}
                lossStory={greatLossStory}
                onLossStoryChange={setGreatLossStory}
                returnToFinalReview={returnToFinalReview}
                onBack={handleBlockBack}
                onContinue={() => void onBlock4Continue()}
                onSkip={returnToFinalReview ? undefined : () => void onBlock4Skip()}
                busy={block4Busy}
                canSubmit={returnToFinalReview || canSubmitBlock4}
                submitDisabledHint={block4SubmitDisabledHint}
                docFiles={teamSourceDocs}
                docUploadError={teamSourceDocError}
                onAddDocFiles={addTeamDocFiles}
                onRemoveDocFile={removeTeamDocFile}
                controlledWizardIndex={greatWizardIndex}
                onWizardIndexChange={setGreatWizardIndex}
                suggestionContext={suggestionContext}
              />
            </div>
          )}

          {step === 6 && (
            <div
              className={cn(
                'flex min-h-0 w-full flex-1 flex-col items-stretch overflow-hidden pt-1 sm:pt-2',
                stepAnim,
              )}
              key="p6-culture"
            >
              {submitError ? (
                <Alert variant="destructive" className="mb-4 w-full border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamCultureStep
                voiceStyleIds={cultureVoiceStyleIds}
                onVoiceStyleIdsChange={setCultureVoiceStyleIds}
                voiceStyleCustom={cultureVoiceStyleCustom}
                onVoiceStyleCustomChange={setCultureVoiceStyleCustom}
                coreValues={cultureCoreValues}
                onCoreValuesChange={setCultureCoreValues}
                dayOnePride={cultureDayOnePride}
                onDayOnePrideChange={setCultureDayOnePride}
                offLimits={cultureOffLimits}
                onOffLimitsChange={setCultureOffLimits}
                returnToFinalReview={returnToFinalReview}
                onBack={handleBlockBack}
                onContinue={() => void onBlock5Continue()}
                busy={block5Busy}
                canSubmit={returnToFinalReview || canSubmitBlock5}
                submitDisabledHint={block5SubmitDisabledHint}
                docFiles={teamSourceDocs}
                docUploadError={teamSourceDocError}
                onAddDocFiles={addTeamDocFiles}
                onRemoveDocFile={removeTeamDocFile}
                controlledWizardIndex={cultureWizardIndex}
                onWizardIndexChange={setCultureWizardIndex}
                suggestionContext={suggestionContext}
              />
            </div>
          )}

          {step === 7 && (
            <div className={cn('w-full', stepAnim)} key="p7-ai-data">
              {submitError ? (
                <Alert variant="destructive" className="mx-auto mb-4 max-w-5xl">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              <TeamOnboardingIntegrationsStep
                companyWebsite={teamCompanyWebsite}
                crmTouched={crmTouched}
                crmOAuthBusy={crmOAuthBusy}
                onConnectCrm={() => void onConnectCrm()}
                docTouched={docTouched}
                docFile={docFile}
                docError={docError}
                onPickFile={onPickFile}
                onSkipIntegrations={onSkipIntegrations}
                onEditWebsite={() => {
                  setSubmitError(null);
                  if (returnToFinalReview) {
                    startFinalReviewEdit(0, { companyWizardIndex: 0 });
                    return;
                  }
                  setStep(0);
                  setCompanyWizardIndex(0);
                }}
                onContinueToReview={() => {
                  setSubmitError(null);
                  if (returnToFinalReview) exitToFinalReview();
                  else setStep(TEAM_FINAL_REVIEW_STEP);
                }}
                returnToFinalReview={returnToFinalReview}
                finishingTeamSetup={finishingTeamSetup}
                backLabel={returnToFinalReview ? 'Back to review' : 'Back'}
                onBack={handleBlockBack}
              />
            </div>
          )}

          {step === 8 && (
            <div
              className={cn(
                'mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col items-stretch overflow-hidden',
                stepAnim,
              )}
              key="p8-final-review"
            >
              <TeamOnboardingFinalReview
                sections={finalReviewSections}
                addenda={finalReviewAddenda}
                onAddendumChange={(i, v) => {
                  setFinalReviewAddenda((prev) => {
                    const n = [...prev];
                    n[i] = v;
                    return n;
                  });
                }}
                onBack={() => {
                  setSubmitError(null);
                  goBack();
                }}
                onFinish={(opts) => {
                  setSubmitError(null);
                  void runFinish(false, opts);
                }}
                busy={finishingTeamSetup}
              />
            </div>
          )}
        </>
      </div>
    </div>
  );
}