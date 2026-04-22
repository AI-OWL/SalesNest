'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ChevronLeft, ChevronRight, Globe, Loader2, Pencil } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { useIndustryContextStore } from '@/store/industryContextStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { cn } from '@/lib/utils';
import type { CompanyDnaInput, HatchConfigInput } from '@/features/hatch-admin/api';
import { getDnaEnrichmentStatus } from '@/features/hatch-admin/api';
import {
  buildCustomMethodology,
  CUSTOM_METHODOLOGY_MIN_LENGTH,
  getCustomMethodologyDetail,
  getMethodologySelectValue,
  isSalesMethodologyComplete,
  METHODOLOGY_OPTION_LABELS,
  METHODOLOGY_SELECT_VALUES,
} from '@/features/hatch-admin/lib/salesMethodology';
import { Button } from '@/components/ui/button';
import { HATCH_COMMAND_DEEP_TILE_CLASS } from '@/components/hatch/hatchUiTokens';

const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
const PROSPECT_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1001-5000', '5000+'];
const INDUSTRIES = [
  'SaaS',
  'Healthcare',
  'Financial Services',
  'Manufacturing',
  'Retail',
  'Automotive',
  'Real Estate',
  'Professional Services',
  'Education',
  'Government',
  'Energy',
  'Logistics',
  'Other',
] as const;

/** Visual layer — tokens: border, card, primary, success, warning, destructive, nestAccent (dashboard) */
const dna = {
  pageRoot: 'w-full max-w-4xl mx-auto px-1 py-2 text-foreground sm:px-0',
  inner: 'w-full',
  loadSpinner: 'text-primary',
  pageEyebrow: 'text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground',
  title: 'mt-1 text-xl font-semibold leading-tight tracking-tight text-foreground',
  subtitle: 'mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground',
  stepContext: 'mt-2 text-xs text-muted-foreground',
  skeleton: 'animate-pulse rounded-2xl border border-border bg-card p-6 min-h-[12rem] relative overflow-hidden',
  skeletonText: 'h-2 w-3/5 rounded bg-muted mb-3',
  skeletonTextNarrow: 'h-2 w-2/3 max-w-xs rounded bg-muted',
  skeletonMessage: 'mt-3 text-center text-sm text-muted-foreground',
  alert: 'mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive',
  /** Match Live pulse “Weekly insight” (HatchManagerCommandCenter) */
  enrichPanel:
    'mt-4 rounded-xl border border-nestAccent/25 bg-gradient-to-br from-nestAccent/[0.12] via-nestAccent/[0.04] to-transparent p-4',
  enrichPanelLabel: 'mb-2 text-[10px] font-bold uppercase tracking-[0.15em] text-foreground/90',
  enrichInline: 'mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground',
  enrichSourceChip:
    'inline-flex items-center rounded-full border border-border/80 bg-background/60 px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground',
  enrichError: 'mb-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs text-destructive',
  topBar: 'mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-5',
  titleBlock: 'min-w-0 flex-1',
  /** Data completeness: same bar rhythm as analytics / course hub (h-1.5, track muted, fill primary) */
  progressLabel: 'text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground',
  progressRow: 'mt-0 flex w-full min-w-0 items-baseline justify-between gap-2',
  completenessBar: 'h-1.5 w-full min-w-0 flex-1 max-w-md overflow-hidden rounded-full bg-muted',
  completenessFill: 'h-full rounded-full bg-primary transition-all duration-300',
  progressPct: 'shrink-0 text-xs font-medium tabular-nums text-muted-foreground',
  savingHint: 'min-h-[1em] text-xs text-muted-foreground',
  card: cn(HATCH_COMMAND_DEEP_TILE_CLASS, 'min-h-[22rem] p-5 sm:p-6'),
  cardEyebrow: 'text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground',
  cardHeader: 'mt-1 flex items-start justify-between gap-4',
  cardTitle: 'text-lg font-semibold leading-snug tracking-tight text-foreground',
  cardSub: 'mt-0.5 text-sm leading-relaxed text-muted-foreground',
  cardEdit:
    'inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary',
  cardHeaderRule: 'my-4 border-0 border-t border-border/60',
  fieldGrid2:
    'grid grid-cols-1 gap-0 divide-y divide-border/50 border-b border-border/50 py-0 md:grid-cols-2 md:gap-x-8 md:divide-y-0',
  fieldCol: 'min-w-0 space-y-1.5 py-3.5 first:pt-0 md:py-3.5',
  fieldFull: 'min-w-0 space-y-1.5 border-b border-border/50 py-3.5 last:border-0',
  field: 'min-w-0 space-y-1.5 border-b border-border/50 py-3.5 last:border-0',
  fieldLabelRow: 'flex flex-wrap items-center gap-2',
  label: 'text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground',
  input:
    'mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  textarea:
    'mt-1 min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  select:
    'mt-1 flex h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  dnaListWrap: 'mt-1 [&_input]:bg-background [&_input]:text-foreground [&_input]:border-border [&_button]:border-border',
  chipRow: 'mt-1 flex flex-wrap gap-2',
  chip: 'inline-flex cursor-pointer rounded-full border border-border bg-muted/50 px-2.5 py-1.5 text-xs text-foreground dark:bg-white/[0.06]',
  valueText: 'mt-1 text-sm font-normal leading-relaxed text-foreground',
  valueMuted: 'mt-1 text-sm text-muted-foreground',
  emptyRow: 'mt-1 flex flex-wrap items-baseline gap-2 text-sm',
  addLink: 'text-xs font-medium text-primary hover:underline underline-offset-2',
  cardBodyAnimate: 'animate-in fade-in slide-in-from-right-2 duration-200',
  draftActions: 'mt-3 flex flex-wrap justify-end gap-2',
  navRow: 'mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4',
  stepDotsRow: 'flex items-center gap-2.5',
  stepDot: 'h-1.5 w-1.5 rounded-full border border-primary/30 bg-transparent',
  stepDotActive: 'h-1.5 w-1.5 rounded-full border-0 bg-primary shadow-sm',
  navStepCaption: 'text-[10px] font-medium uppercase tracking-wide text-muted-foreground',
  navButtons: 'flex flex-wrap gap-2',
} as const;

const CARDS: { id: string; eyebrow: string; title: string; sub: string }[] = [
  {
    id: 'snap',
    eyebrow: 'Company setup',
    title: 'Company snapshot',
    sub: 'Basics the rest of Hatch will reference everywhere.',
  },
  {
    id: 'product',
    eyebrow: 'Offer & story',
    title: 'What you sell',
    sub: 'What you offer and why it wins over alternatives.',
  },
  {
    id: 'icp',
    eyebrow: 'Buyer context',
    title: 'Who you sell to',
    sub: 'Roles, ICP, and the size of company you target.',
  },
  {
    id: 'method',
    eyebrow: 'Sales motion',
    title: 'How you sell',
    sub: 'Methodology and the buying scenarios you train against.',
  },
  {
    id: 'objections',
    eyebrow: 'Objections & market',
    title: 'Objections & challenges',
    sub: 'Objections to drill and market context to watch.',
  },
];

type Confidence = 'high' | 'medium' | 'low';

function readFieldConfidence(
  ai: Record<string, unknown> | null | undefined,
  key: string,
): Confidence | null {
  if (!ai || typeof ai !== 'object') return null;
  const fc = (ai as { field_confidence?: Record<string, string> }).field_confidence;
  if (!fc || typeof fc !== 'object') return null;
  const v = fc[key];
  if (v === 'high' || v === 'medium' || v === 'low') return v;
  return null;
}

function competitiveFromInsights(
  companyDna: { ai_insights: Record<string, unknown> | null } | null,
): string {
  if (!companyDna?.ai_insights || typeof companyDna.ai_insights !== 'object') return '';
  const ins = companyDna.ai_insights as { competitive_landscape_notes?: string };
  return typeof ins.competitive_landscape_notes === 'string' ? ins.competitive_landscape_notes : '';
}

function formatMethodologyForView(
  form: CompanyDnaInput,
  customMethodologyNotes: string,
): string {
  const s = (form.sales_methodology || '').trim();
  if (s.startsWith('{')) {
    try {
      const p = JSON.parse(s) as { type?: string; description?: string };
      if (p.type === 'custom' && p.description) return p.description;
    } catch {
      return s;
    }
  }
  if (getMethodologySelectValue(s) === 'Custom') {
    return (customMethodologyNotes || getCustomMethodologyDetail(s) || s).trim();
  }
  return s;
}

function buildSalesMethodologyForApi(
  form: CompanyDnaInput,
  customMethodologyNotes: string,
  customMethodMix: string[],
): string {
  const methodSel = getMethodologySelectValue(form.sales_methodology);
  if (methodSel === 'Custom' && (customMethodologyNotes.trim() || customMethodMix.length > 0)) {
    return JSON.stringify({
      type: 'custom',
      description: customMethodologyNotes.trim(),
      mixed_methods: customMethodMix,
    });
  }
  if (methodSel === 'Custom') {
    const detail = getCustomMethodologyDetail(form.sales_methodology);
    return detail ? buildCustomMethodology(detail) : 'Custom';
  }
  return (form.sales_methodology || '').trim();
}

function parseStoredMethodology(raw: string | null | undefined) {
  let sm = (raw || '').trim();
  let customNotes = '';
  let customMix: string[] = [];
  if (sm.startsWith('{')) {
    try {
      const parsed = JSON.parse(sm) as { type?: string; description?: string; mixed_methods?: string[] };
      if (parsed?.type === 'custom') {
        customNotes = parsed.description || '';
        customMix = Array.isArray(parsed.mixed_methods) ? parsed.mixed_methods : [];
        sm = 'Custom';
      }
    } catch {
      /* keep */
    }
  }
  return { sm, customNotes, customMix };
}

function methodologyFulfilled(
  form: CompanyDnaInput,
  customNotes: string,
  customMix: string[],
): boolean {
  return isSalesMethodologyComplete(
    buildSalesMethodologyForApi(form, customNotes, customMix),
  );
}

function ConfidenceBadge({
  level,
  fieldKey,
  ai,
}: {
  level: Confidence | null;
  fieldKey: string;
  ai: Record<string, unknown> | null | undefined;
}) {
  const resolved = level ?? readFieldConfidence(ai, fieldKey);
  if (!resolved) {
    return (
      <span className="badge-chip inline-flex items-center rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        Unrated
      </span>
    );
  }
  const low = resolved === 'low';
  const tone =
    resolved === 'high'
      ? 'border-success/35 bg-success/10 text-success'
      : resolved === 'medium'
        ? 'border-warning/35 bg-warning/10 text-warning'
        : 'border-destructive/40 bg-destructive/10 text-destructive';
  return (
    <span
      className={cn(
        'badge-chip inline-flex max-w-full items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
        tone,
      )}
    >
      {low ? (
        <>
          <span>Review</span>
          <span> · low</span>
        </>
      ) : (
        <span className="capitalize">{resolved}</span>
      )}
    </span>
  );
}

function DisplayValue({ children, onAdd }: { children: string; onAdd?: () => void }) {
  if (!children.trim()) {
    return (
      <div className={dna.emptyRow}>
        <span className="text-muted-foreground">— Not set</span>
        {onAdd ? (
          <button type="button" onClick={onAdd} className={dna.addLink}>
            Add
          </button>
        ) : null}
      </div>
    );
  }
  return <p className={dna.valueText}>{children}</p>;
}

export default function CompanyDnaPageClient() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { isSetup } = paths;
  const { activeContext } = useIndustryContextStore();
  const profile = useAuthStore((s) => s.profile);

  const {
    companyDna,
    hatchConfig,
    saving,
    error,
    fetchCompanyDna,
    saveCompanyDna,
    fetchHatchConfig,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(0);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const [editing, setEditing] = useState(false);
  const [enrichStatus, setEnrichStatus] = useState<import('@/features/hatch-admin/api').DnaEnrichmentStatus | null>(
    null,
  );

  const [form, setForm] = useState<CompanyDnaInput>({
    company_name: '',
    industry: '',
    company_size: '',
    company_one_pager: '',
    company_description: '',
    company_website: '',
    prospect_roles: [],
    icp_description: '',
    prospect_company_size_range: '',
    sales_methodology: '',
  });
  const [hatch, setHatch] = useState<{
    product_description: string;
    core_value_proposition: string;
    common_objections: string[];
    common_buying_scenarios: string[];
  }>({
    product_description: '',
    core_value_proposition: '',
    common_objections: [],
    common_buying_scenarios: [],
  });
  const [customMethodologyNotes, setCustomMethodologyNotes] = useState('');
  const [customMethodMix, setCustomMethodMix] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([fetchCompanyDna(), fetchHatchConfig()]);
        const oid = useHatchAdminStore.getState().companyDna?.organization_id;
        const poid = (useAuthStore.getState().profile as { organization_id?: string } | null)?.organization_id;
        const org = oid || poid;
        if (org) {
          const r = await getDnaEnrichmentStatus(org);
          if (r.data && !r.error) {
            setEnrichStatus(r.data);
          }
        }
      } finally {
        setReady(true);
      }
    })();
  }, [fetchCompanyDna, fetchHatchConfig]);

  useEffect(() => {
    if (companyDna) {
      const p = parseStoredMethodology(companyDna.sales_methodology);
      setCustomMethodologyNotes(p.customNotes);
      setCustomMethodMix(p.customMix);
      setForm({
        company_name: companyDna.company_name || '',
        industry: companyDna.industry || '',
        company_size: companyDna.company_size || '',
        company_one_pager: companyDna.company_one_pager || '',
        company_description: companyDna.company_description || '',
        company_website: companyDna.company_website || '',
        prospect_roles: companyDna.prospect_roles || [],
        icp_description: companyDna.icp_description || '',
        prospect_company_size_range: companyDna.prospect_company_size_range || '',
        sales_methodology: p.sm,
      });
    }
  }, [companyDna]);

  useEffect(() => {
    if (hatchConfig) {
      setHatch({
        product_description: hatchConfig.product_description || '',
        core_value_proposition: hatchConfig.core_value_proposition || '',
        common_objections: (hatchConfig.common_objections as string[]) || [],
        common_buying_scenarios: (hatchConfig.common_buying_scenarios as string[]) || [],
      });
    }
  }, [hatchConfig]);

  useEffect(() => {
    setForm((prev) => {
      if ((prev.industry || '').trim() || !activeContext?.label) return prev;
      return { ...prev, industry: activeContext.label };
    });
  }, [activeContext?.id, activeContext?.label]);

  useEffect(() => {
    setVisited((v) => new Set([...v, active]));
  }, [active]);

  const orgId = companyDna?.organization_id || (profile?.organization_id as string | undefined) || null;

  useEffect(() => {
    if (!orgId || enrichStatus?.status !== 'pending') return;
    let cancel = false;
    const apply = (data: import('@/features/hatch-admin/api').DnaEnrichmentStatus) => {
      setEnrichStatus(data);
      if (data.status === 'complete') {
        void fetchCompanyDna({ silent: true });
        void fetchHatchConfig();
      }
    };
    const tick = async () => {
      const r = await getDnaEnrichmentStatus(orgId);
      if (cancel) return;
      if (r.error || !r.data) return;
      apply(r.data);
    };
    const interval = setInterval(tick, 3000);
    return () => {
      cancel = true;
      clearInterval(interval);
    };
  }, [orgId, enrichStatus?.status, fetchCompanyDna, fetchHatchConfig]);

  const allCardsVisited = visited.size >= CARDS.length;

  const fieldCoveragePercent = useMemo(() => {
    const checks: boolean[] = [
      !!form.company_name?.trim(),
      !!form.industry?.trim(),
      !!form.company_size?.trim(),
      !!form.company_website?.trim(),
      !!form.company_description?.trim(),
      !!hatch.product_description?.trim(),
      !!hatch.core_value_proposition?.trim(),
      !!form.company_one_pager?.trim(),
      (form.prospect_roles || []).length > 0,
      !!form.icp_description?.trim(),
      !!form.prospect_company_size_range?.trim(),
      methodologyFulfilled(form, customMethodologyNotes, customMethodMix),
      (hatch.common_buying_scenarios || []).length > 0,
      (hatch.common_objections || []).length > 0,
    ];
    const n = checks.filter(Boolean).length;
    return Math.round((n / checks.length) * 100);
  }, [form, hatch, customMethodologyNotes, customMethodMix]);

  const ai = companyDna?.ai_insights as Record<string, unknown> | null | undefined;

  const startEdit = () => setEditing(true);
  const cancelEdit = useCallback(() => {
    if (companyDna) {
      const p = parseStoredMethodology(companyDna.sales_methodology);
      setForm({
        company_name: companyDna.company_name || '',
        industry: companyDna.industry || '',
        company_size: companyDna.company_size || '',
        company_one_pager: companyDna.company_one_pager || '',
        company_description: companyDna.company_description || '',
        company_website: companyDna.company_website || '',
        prospect_roles: companyDna.prospect_roles || [],
        icp_description: companyDna.icp_description || '',
        prospect_company_size_range: companyDna.prospect_company_size_range || '',
        sales_methodology: p.sm,
      });
      setCustomMethodologyNotes(p.customNotes);
      setCustomMethodMix(p.customMix);
    }
    if (hatchConfig) {
      setHatch({
        product_description: hatchConfig.product_description || '',
        core_value_proposition: hatchConfig.core_value_proposition || '',
        common_objections: (hatchConfig.common_objections as string[]) || [],
        common_buying_scenarios: (hatchConfig.common_buying_scenarios as string[]) || [],
      });
    }
    setEditing(false);
  }, [companyDna, hatchConfig]);

  const saveDnaSimplified = useCallback(async () => {
    const sm = buildSalesMethodologyForApi(form, customMethodologyNotes, customMethodMix);
    return saveCompanyDna({ ...form, sales_methodology: sm });
  }, [form, customMethodologyNotes, customMethodMix, saveCompanyDna]);

  const saveHatchPart = (patch: Partial<HatchConfigInput>) => saveHatchConfig(patch);

  const saveCurrentCard = async (card: number) => {
    clearError();
    if (card === 0) {
      return saveDnaSimplified();
    }
    if (card === 1) {
      const ok1 = await saveDnaSimplified();
      if (!ok1) return false;
      return saveHatchPart({
        product_description: hatch.product_description,
        core_value_proposition: hatch.core_value_proposition,
      });
    }
    if (card === 2) {
      return saveDnaSimplified();
    }
    if (card === 3) {
      const ok = await saveDnaSimplified();
      if (!ok) return false;
      return saveHatchPart({ common_buying_scenarios: hatch.common_buying_scenarios });
    }
    if (card === 4) {
      return saveHatchPart({ common_objections: hatch.common_objections });
    }
    return false;
  };

  const handleSaveCard = async () => {
    const ok = await saveCurrentCard(active);
    if (ok) {
      setEditing(false);
    }
  };

  const handleConfirm = async () => {
    clearError();
    if (!allCardsVisited) return;
    const smFinal = buildSalesMethodologyForApi(form, customMethodologyNotes, customMethodMix);
    const dnaOk = await saveCompanyDna({ ...form, sales_methodology: smFinal });
    const hOk = await saveHatchConfig({
      product_description: hatch.product_description,
      core_value_proposition: hatch.core_value_proposition,
      common_objections: hatch.common_objections,
      common_buying_scenarios: hatch.common_buying_scenarios,
    } satisfies HatchConfigInput);
    if (dnaOk && hOk) {
      if (isSetup) {
        router.push(paths.messaging);
      } else {
        router.refresh();
      }
    }
  };

  const isPendingEnrichment = enrichStatus?.status === 'pending';
  const enrichComplete = enrichStatus?.status === 'complete';
  const enrichFailed = enrichStatus?.status === 'failed';
  const showEnrichOkBanner = enrichComplete;

  if (!ready) {
    const sk = (
      <div className={dna.pageRoot} role="status">
        <div className={dna.inner}>
          <div className="flex min-h-[240px] items-center justify-center">
            <Loader2 className={cn('h-7 w-7 shrink-0 animate-spin', dna.loadSpinner)} />
          </div>
        </div>
      </div>
    );
    return isSetup ? sk : <HatchLeadLibraryPageChrome>{sk}</HatchLeadLibraryPageChrome>;
  }

  if (isPendingEnrichment) {
    const sk = (
      <div className={dna.pageRoot}>
        <div className={dna.inner}>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Company DNA</h1>
          <p className={dna.subtitle}>We&apos;re enriching your company profile. This can take a minute.</p>
          <div className={dna.skeleton} aria-hidden>
            <div className={dna.skeletonText} />
            <div className={dna.skeletonText} />
            <div className={dna.skeletonTextNarrow} />
            <p className={dna.skeletonMessage}>Analyzing your company…</p>
          </div>
        </div>
      </div>
    );
    return isSetup ? sk : <HatchLeadLibraryPageChrome>{sk}</HatchLeadLibraryPageChrome>;
  }

  const page = (
    <div className={dna.pageRoot}>
      <div className={dna.inner}>
        {error ? (
          <div className={dna.alert} role="alert">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}
        {enrichFailed && enrichStatus?.error ? (
          <div className={dna.enrichError} role="alert">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{enrichStatus.error}</span>
          </div>
        ) : null}

        <div className={dna.topBar}>
          <div className={dna.titleBlock}>
            <p className={dna.pageEyebrow}>Hatch admin</p>
            <h1 className={dna.title}>Company DNA</h1>
            <p className={dna.subtitle}>Review what we learned about your company</p>
            <p className={dna.stepContext}>
              Step {active + 1} of {CARDS.length} · {CARDS[active].title}
            </p>
            {showEnrichOkBanner ? (
              <div className={dna.enrichPanel}>
                <p className={dna.enrichPanelLabel}>Enrichment</p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  We merged public signals into this profile. Sources used for this run:
                </p>
                <p className={cn(dna.enrichInline, 'mt-2')}>
                  <Globe className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
                  <span className="font-medium text-foreground/80">Sourced from</span>
                  {['Website', 'LinkedIn', 'News'].map((src) => (
                    <span key={src} className={dna.enrichSourceChip}>
                      {src}
                    </span>
                  ))}
                </p>
              </div>
            ) : null}
            <div className="mt-3 w-full min-w-0 max-w-md">
              <div className={dna.progressRow}>
                <span className={dna.progressLabel}>Data completeness</span>
                <span
                  className={cn(dna.progressPct, 'text-right')}
                  aria-label={`${fieldCoveragePercent} percent complete`}
                >
                  {fieldCoveragePercent}% complete
                </span>
              </div>
              <div className="mt-1.5 w-full" aria-hidden>
                <div className={dna.completenessBar}>
                  <div className={dna.completenessFill} style={{ width: `${fieldCoveragePercent}%` }} />
                </div>
              </div>
            </div>
            <p className={cn(dna.savingHint, 'mt-1')} aria-live="polite">
              {saving ? 'Saving…' : ' '}
            </p>
          </div>
          <Button
            type="button"
            size="default"
            className="h-10 shrink-0 rounded-xl shadow-btn-3d"
            disabled={saving || !allCardsVisited}
            onClick={handleConfirm}
          >
            {saving ? 'Saving…' : 'Confirm & save'}
          </Button>
        </div>

        <div className={dna.card}>
          <p className={dna.cardEyebrow}>{CARDS[active].eyebrow}</p>
          <div className={dna.cardHeader}>
            <div>
              <h2 className={dna.cardTitle}>{CARDS[active].title}</h2>
              <p className={dna.cardSub}>{CARDS[active].sub}</p>
            </div>
            {editing ? null : (
              <button type="button" className={dna.cardEdit} onClick={startEdit}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
          </div>
          <hr className={dna.cardHeaderRule} />

          <div key={active} className={cn(dna.cardBodyAnimate, 'min-h-0')}>
          {active === 0 && (
            <section className="space-y-0">
              <div className={dna.fieldGrid2}>
                <div className={dna.fieldCol}>
              <div className={dna.fieldLabelRow}>
                <span className={dna.label}>Company name</span>
                <ConfidenceBadge
                  level={readFieldConfidence(ai, 'company_name')}
                  fieldKey="company_name"
                  ai={ai}
                />
              </div>
                {editing ? (
                  <input
                    className={dna.input}
                    value={form.company_name}
                    onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
                  />
                ) : (
                  <DisplayValue onAdd={startEdit}>{form.company_name}</DisplayValue>
                )}
                </div>
                <div className={dna.fieldCol}>
              <div className={dna.fieldLabelRow}>
                <span className={dna.label}>Industry</span>
                <ConfidenceBadge level={readFieldConfidence(ai, 'industry')} fieldKey="industry" ai={ai} />
              </div>
                {editing ? (
                  <>
                    <input
                      className={dna.input}
                      value={form.industry || ''}
                      onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                      list="hatch-dna-industry"
                    />
                    <datalist id="hatch-dna-industry">
                      {INDUSTRIES.map((i) => (
                        <option key={i} value={i} />
                      ))}
                    </datalist>
                  </>
                ) : (
                  <DisplayValue onAdd={startEdit}>{form.industry || ''}</DisplayValue>
                )}
                </div>
              </div>
              <div className={dna.fieldGrid2}>
                <div className={dna.fieldCol}>
              <div className={dna.fieldLabelRow}>
                <span className={dna.label}>Company size</span>
                <ConfidenceBadge
                  level={readFieldConfidence(ai, 'company_size')}
                  fieldKey="company_size"
                  ai={ai}
                />
              </div>
                {editing ? (
                  <select
                    className={dna.select}
                    value={form.company_size || ''}
                    onChange={(e) => setForm((f) => ({ ...f, company_size: e.target.value }))}
                  >
                    <option value="">Select size</option>
                    {COMPANY_SIZES.map((s) => (
                      <option key={s} value={s}>
                        {s} employees
                      </option>
                    ))}
                  </select>
                ) : (
                  <DisplayValue onAdd={startEdit}>{form.company_size ? `${form.company_size} employees` : ''}</DisplayValue>
                )}
                </div>
                <div className={dna.fieldCol}>
              <div className={dna.fieldLabelRow}>
                <span className={dna.label}>Website</span>
                <ConfidenceBadge
                  level={readFieldConfidence(ai, 'company_website')}
                  fieldKey="company_website"
                  ai={ai}
                />
              </div>
                {editing ? (
                  <input
                    className={dna.input}
                    value={form.company_website || ''}
                    onChange={(e) => setForm((f) => ({ ...f, company_website: e.target.value }))}
                    inputMode="url"
                    placeholder="https://…"
                  />
                ) : (
                  <DisplayValue onAdd={startEdit}>{form.company_website || ''}</DisplayValue>
                )}
                </div>
              </div>
              <div className={dna.fieldFull}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>One-line description</span>
                  <ConfidenceBadge level={readFieldConfidence(ai, 'company_description')} fieldKey="company_description" ai={ai} />
                </div>
                {editing ? (
                  <input
                    className={dna.input}
                    value={form.company_description || ''}
                    onChange={(e) => setForm((f) => ({ ...f, company_description: e.target.value }))}
                    placeholder="What you do in one line"
                  />
                ) : (
                  <DisplayValue onAdd={startEdit}>{form.company_description || ''}</DisplayValue>
                )}
              </div>
            </section>
          )}

          {active === 1 && (
            <section>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Product or service</span>
                  <ConfidenceBadge level={readFieldConfidence(ai, 'product_description')} fieldKey="product_description" ai={ai} />
                </div>
                {editing ? (
                  <textarea
                    className={dna.textarea}
                    value={hatch.product_description}
                    onChange={(e) => setHatch((h) => ({ ...h, product_description: e.target.value }))}
                    rows={4}
                  />
                ) : (
                  <DisplayValue onAdd={startEdit}>{hatch.product_description}</DisplayValue>
                )}
              </div>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Value proposition</span>
                  <ConfidenceBadge
                    level={readFieldConfidence(ai, 'core_value_proposition')}
                    fieldKey="core_value_proposition"
                    ai={ai}
                  />
                </div>
                {editing ? (
                  <textarea
                    className={dna.textarea}
                    value={hatch.core_value_proposition}
                    onChange={(e) => setHatch((h) => ({ ...h, core_value_proposition: e.target.value }))}
                    rows={4}
                  />
                ) : (
                  <DisplayValue onAdd={startEdit}>{hatch.core_value_proposition}</DisplayValue>
                )}
              </div>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Differentiator</span>
                  <ConfidenceBadge
                    level={readFieldConfidence(ai, 'company_one_pager')}
                    fieldKey="company_one_pager"
                    ai={ai}
                  />
                </div>
                {editing ? (
                  <textarea
                    className={dna.textarea}
                    value={form.company_one_pager || ''}
                    onChange={(e) => setForm((f) => ({ ...f, company_one_pager: e.target.value }))}
                    rows={3}
                    placeholder="Why you win"
                  />
                ) : (
                  <DisplayValue onAdd={startEdit}>{form.company_one_pager || ''}</DisplayValue>
                )}
              </div>
            </section>
          )}

          {active === 2 && (
            <section>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Target roles</span>
                  <ConfidenceBadge level={readFieldConfidence(ai, 'prospect_roles')} fieldKey="prospect_roles" ai={ai} />
                </div>
                {editing ? (
                  <div className={dna.dnaListWrap}>
                    <DynamicListInput
                      items={form.prospect_roles || []}
                      onChange={(r) => setForm((f) => ({ ...f, prospect_roles: r }))}
                      placeholder="Add a role (e.g. VP Sales)…"
                      maxItems={10}
                    />
                  </div>
                ) : (
                  <div className={dna.chipRow}>
                    {(form.prospect_roles || []).length
                      ? (form.prospect_roles || []).map((r) => (
                          <span key={r} className={dna.chip}>
                            {r}
                          </span>
                        ))
                      : (
                        <div className={dna.emptyRow}>
                          <span className="text-muted-foreground">— Not set</span>
                          <button type="button" onClick={startEdit} className={dna.addLink}>
                            Add
                          </button>
                        </div>
                      )}
                  </div>
                )}
              </div>
              <div className={dna.fieldGrid2}>
                <div className={dna.fieldCol}>
                  <div className={dna.fieldLabelRow}>
                    <span className={dna.label}>ICP description</span>
                    <ConfidenceBadge level={readFieldConfidence(ai, 'icp_description')} fieldKey="icp_description" ai={ai} />
                  </div>
                  {editing ? (
                    <textarea
                      className={dna.textarea}
                      value={form.icp_description || ''}
                      onChange={(e) => setForm((f) => ({ ...f, icp_description: e.target.value }))}
                      rows={4}
                    />
                  ) : (
                    <DisplayValue onAdd={startEdit}>{form.icp_description || ''}</DisplayValue>
                  )}
                </div>
                <div className={dna.fieldCol}>
                  <div className={dna.fieldLabelRow}>
                    <span className={dna.label}>Prospect company size</span>
                    <ConfidenceBadge
                      level={readFieldConfidence(ai, 'prospect_company_size_range')}
                      fieldKey="prospect_company_size_range"
                      ai={ai}
                    />
                  </div>
                  {editing ? (
                    <select
                      className={dna.select}
                      value={form.prospect_company_size_range || ''}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, prospect_company_size_range: e.target.value }))
                      }
                    >
                      <option value="">Select</option>
                      {PROSPECT_SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s} employees
                        </option>
                      ))}
                    </select>
                  ) : (
                    <DisplayValue onAdd={startEdit}>
                      {form.prospect_company_size_range ? `${form.prospect_company_size_range} employees` : ''}
                    </DisplayValue>
                  )}
                </div>
              </div>
            </section>
          )}

          {active === 3 && (
            <section>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Sales methodology</span>
                  <ConfidenceBadge
                    level={readFieldConfidence(ai, 'sales_methodology')}
                    fieldKey="sales_methodology"
                    ai={ai}
                  />
                </div>
                {editing ? (
                  <>
                    <select
                      className={dna.select}
                      value={getMethodologySelectValue(form.sales_methodology)}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === 'Custom') {
                          setForm((f) => ({ ...f, sales_methodology: 'Custom' }));
                        } else {
                          setForm((f) => ({ ...f, sales_methodology: v }));
                        }
                      }}
                    >
                      <option value="">Select</option>
                      {METHODOLOGY_SELECT_VALUES.map((m) => (
                        <option key={m} value={m}>
                          {METHODOLOGY_OPTION_LABELS[m] ?? m}
                        </option>
                      ))}
                    </select>
                    {getMethodologySelectValue(form.sales_methodology) === 'Custom' ? (
                      <div className="mt-3 space-y-2" style={{ marginTop: 12 }}>
                        <div className={dna.fieldLabelRow}>
                          <span className={dna.label}>Describe your approach</span>
                          <ConfidenceBadge
                            level={readFieldConfidence(ai, 'sales_methodology')}
                            fieldKey="sales_methodology"
                            ai={ai}
                          />
                        </div>
                        <textarea
                          className={dna.textarea}
                          value={customMethodologyNotes || getCustomMethodologyDetail(form.sales_methodology) || ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            setCustomMethodologyNotes(v);
                            if (customMethodMix.length > 0) {
                              setForm((f) => ({
                                ...f,
                                sales_methodology: JSON.stringify({
                                  type: 'custom',
                                  description: v,
                                  mixed_methods: customMethodMix,
                                }),
                              }));
                            } else {
                              setForm((f) => ({ ...f, sales_methodology: buildCustomMethodology(v) }));
                            }
                          }}
                          rows={3}
                        />
                        <p className={dna.savingHint}>
                          {CUSTOM_METHODOLOGY_MIN_LENGTH}+ characters, or add frameworks you blend below.
                        </p>
                        <div className="flex flex-wrap gap-2" style={{ gap: 8, marginTop: 8 }}>
                          {['SPIN Selling', 'Challenger', 'Consultative', 'MEDDIC', 'Sandler', 'Solution Selling', 'Inbound'].map(
                            (name) => {
                              const on = customMethodMix.includes(name);
                              return (
                                <button
                                  key={name}
                                  type="button"
                                  onClick={() => {
                                    const next = on
                                      ? customMethodMix.filter((x) => x !== name)
                                      : [...customMethodMix, name];
                                    const line = (
                                      customMethodologyNotes ||
                                      getCustomMethodologyDetail(form.sales_methodology) ||
                                      ''
                                    ).trim();
                                    setCustomMethodMix(next);
                                    setForm((f) => ({
                                      ...f,
                                      sales_methodology: JSON.stringify({
                                        type: 'custom',
                                        description: line,
                                        mixed_methods: next,
                                      }),
                                    }));
                                    if (line) {
                                      setCustomMethodologyNotes(line);
                                    }
                                  }}
                                  className={dna.chip}
                                  style={{ cursor: 'pointer' }}
                                >
                                  {name}
                                </button>
                              );
                            },
                          )}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <DisplayValue onAdd={startEdit}>
                    {formatMethodologyForView(form, customMethodologyNotes)}
                  </DisplayValue>
                )}
              </div>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Common buying scenarios</span>
                  <ConfidenceBadge
                    level={readFieldConfidence(ai, 'common_buying_scenarios')}
                    fieldKey="common_buying_scenarios"
                    ai={ai}
                  />
                </div>
                {editing ? (
                  <div className={dna.dnaListWrap}>
                    <DynamicListInput
                      items={hatch.common_buying_scenarios}
                      onChange={(c) => setHatch((h) => ({ ...h, common_buying_scenarios: c }))}
                      placeholder="Add a scenario…"
                      maxItems={12}
                    />
                  </div>
                ) : (
                  <div className={dna.chipRow}>
                    {hatch.common_buying_scenarios.length
                      ? hatch.common_buying_scenarios.map((c) => (
                          <span key={c} className={dna.chip}>
                            {c}
                          </span>
                        ))
                      : (
                        <div className={dna.emptyRow}>
                          <span className="text-muted-foreground">— Not set</span>
                          <button type="button" onClick={startEdit} className={dna.addLink}>
                            Add
                          </button>
                        </div>
                      )}
                  </div>
                )}
              </div>
            </section>
          )}

          {active === 4 && (
            <section>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Common objections</span>
                  <ConfidenceBadge
                    level={readFieldConfidence(ai, 'common_objections')}
                    fieldKey="common_objections"
                    ai={ai}
                  />
                </div>
                {editing ? (
                  <div className={dna.dnaListWrap}>
                    <DynamicListInput
                      items={hatch.common_objections}
                      onChange={(c) => setHatch((h) => ({ ...h, common_objections: c }))}
                      placeholder="Add an objection…"
                      maxItems={12}
                    />
                  </div>
                ) : (
                  <div className={dna.chipRow}>
                    {hatch.common_objections.length
                      ? hatch.common_objections.map((c) => (
                          <span key={c} className={dna.chip}>
                            {c}
                          </span>
                        ))
                      : (
                        <div className={dna.emptyRow}>
                          <span className="text-muted-foreground">— Not set</span>
                          <button type="button" onClick={startEdit} className={dna.addLink}>
                            Add
                          </button>
                        </div>
                      )}
                  </div>
                )}
              </div>
              <div className={dna.field}>
                <div className={dna.fieldLabelRow}>
                  <span className={dna.label}>Competitive & market notes</span>
                  <ConfidenceBadge
                    level={readFieldConfidence(ai, 'competitive_landscape_notes')}
                    fieldKey="competitive_landscape_notes"
                    ai={ai}
                  />
                </div>
                {(() => {
                  const comp = competitiveFromInsights(companyDna);
                  return comp ? (
                    <p className={dna.valueText}>{comp}</p>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-sm text-muted-foreground">
                        When you run AI insight generation, notes can appear here. You can also refine
                        objections above.
                      </p>
                      <div className={dna.emptyRow}>
                        <span className="text-muted-foreground">— Not set</span>
                        <button type="button" onClick={startEdit} className={dna.addLink}>
                          Add
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </section>
          )}

          </div>

          {editing && (
            <div className={dna.draftActions}>
              <Button type="button" variant="outline" className="rounded-lg" onClick={cancelEdit}>
                Cancel
              </Button>
              <Button
                type="button"
                className="rounded-xl shadow-btn-3d"
                onClick={handleSaveCard}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </div>
          )}

          <div className={dna.navRow}>
            <div
              className={dna.stepDotsRow}
              role="img"
              aria-label={`Step ${active + 1} of ${CARDS.length}`}
            >
              {CARDS.map((_, i) => (
                <span
                  key={i}
                  className={i === active ? dna.stepDotActive : dna.stepDot}
                />
              ))}
              <span className={dna.navStepCaption}>
                {active + 1} of {CARDS.length}
              </span>
            </div>
            <div className={dna.navButtons}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-md"
                onClick={() => {
                  setEditing(false);
                  setActive((a) => Math.max(0, a - 1));
                }}
                disabled={active === 0}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-xl px-3 text-xs shadow-btn-3d"
                onClick={() => {
                  setEditing(false);
                  setActive((a) => Math.min(CARDS.length - 1, a + 1));
                }}
                disabled={active >= CARDS.length - 1}
              >
                Next card
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return isSetup ? page : <HatchLeadLibraryPageChrome className="bg-transparent">{page}</HatchLeadLibraryPageChrome>;
}
