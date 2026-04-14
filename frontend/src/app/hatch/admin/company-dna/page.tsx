'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Loader2,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Building2,
  FileText,
  Target,
  TrendingUp,
  ArrowRight,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { InsightsDisplay } from '@/features/hatch-admin/components/InsightsDisplay';
import type { CompanyDnaInput } from '@/features/hatch-admin/api';
import { postHatchEnrichCompany, postHatchImproveText } from '@/features/hatch-admin/api';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { useIndustryContextStore } from '@/store/industryContextStore';
import { DnaFieldLabel } from '@/features/hatch-admin/components/DnaFieldLabel';
import { CompanyDocInput } from '@/features/hatch-admin/components/CompanyDocInput';
import {
  HATCH_SETUP_SELECT_CLASS as selectClass,
  HatchSetupFieldGroup as FieldGroup,
  HatchSetupAiActionButton,
} from '@/features/hatch-admin/components/hatchSetupFormPrimitives';
import {
  ChapterLabel,
  SetupHeadline,
  SetupChapterProgressBars,
  DnaSectionNav,
  SetupSurfaceInput,
  SetupSurfaceTextarea,
  SetupSurfaceSelect,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getDnaCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { cn } from '@/lib/utils';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_NESTED_INSET_TILE_CLASS,
} from '@/components/hatch/hatchUiTokens';
import {
  buildCustomMethodology,
  CUSTOM_METHODOLOGY_MIN_LENGTH,
  getCustomMethodologyDetail,
  getMethodologySelectValue,
  isSalesMethodologyComplete,
  METHODOLOGY_OPTION_LABELS,
  METHODOLOGY_SELECT_VALUES,
} from '@/features/hatch-admin/lib/salesMethodology';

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
];

const STEPS = [
  { key: 'basics', label: 'Basics', short: 'Name & industry', icon: Building2 },
  { key: 'about', label: 'About', short: 'Story & docs', icon: FileText },
  { key: 'target', label: 'Target', short: 'ICP & roles', icon: Target },
  { key: 'sales', label: 'Sales & AI', short: 'Method & insights', icon: TrendingUp },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

const STEP_CONTENT: Record<StepKey, { title: string; subtitle: string }> = {
  basics: { title: 'Company basics', subtitle: 'Name, industry, size, and website.' },
  about: { title: 'About your company', subtitle: 'Describe what you do and what makes you different.' },
  target: { title: 'Your ideal buyer', subtitle: 'Define the roles and companies your team sells to.' },
  sales: { title: 'Sales approach & AI', subtitle: 'Your methodology and AI-generated coaching insights.' },
};

const DNA_MAIN_SHELL = cn('relative z-0 overflow-hidden rounded-2xl', HATCH_DEEP_PANEL_CLASS);
const DNA_FOOTER_BAR = cn(
  'mx-auto flex w-full max-w-4xl flex-col-reverse gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5',
  'dark:border-white/[0.08] dark:shadow-[0_16px_40px_-24px_rgba(0,0,0,0.65)]',
);

export default function CompanyDnaPage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { isSetup } = paths;
  const { activeContext } = useIndustryContextStore();
  const {
    companyDna,
    loading,
    saving,
    generatingInsights,
    error,
    fetchCompanyDna,
    saveCompanyDna,
    generateInsights,
    clearError,
  } = useHatchAdminStore();

  const [step, setStep] = useState<StepKey>('basics');
  const [prefillBannerDismissed, setPrefillBannerDismissed] = useState(false);
  const [enrichingSite, setEnrichingSite] = useState(false);
  const [improvingField, setImprovingField] = useState<'desc' | 'onepager' | null>(null);
  const [customMethodologyNotes, setCustomMethodologyNotes] = useState('');
  const [customMethodMix, setCustomMethodMix] = useState<string[]>([]);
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

  useEffect(() => {
    fetchCompanyDna();
  }, [fetchCompanyDna]);
  useEffect(() => {
    if (companyDna) {
      let sm = companyDna.sales_methodology || '';
      let notes = '';
      let mix: string[] = [];
      if (sm.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(sm) as {
            type?: string;
            description?: string;
            mixed_methods?: string[];
          };
          if (parsed?.type === 'custom') {
            notes = parsed.description || '';
            mix = Array.isArray(parsed.mixed_methods) ? parsed.mixed_methods : [];
            sm = 'Custom';
          }
        } catch {
          /* keep raw */
        }
      }
      setCustomMethodologyNotes(notes);
      setCustomMethodMix(mix);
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
        sales_methodology: sm,
      });
    }
  }, [companyDna]);

  useEffect(() => {
    setForm((prev) => {
      if ((prev.industry || '').trim()) return prev;
      if (!activeContext?.label) return prev;
      return { ...prev, industry: activeContext.label };
    });
  }, [activeContext?.id, activeContext?.label]);

  const updateField = (field: keyof CompanyDnaInput, value: string | string[]) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  const canProceedBasics = form.company_name.trim().length > 0 && (form.industry || '').trim().length > 0;
  const canProceedAbout = (form.company_description || '').trim().length > 0;
  const canProceedTarget =
    (form.icp_description || '').trim().length > 0 && (form.prospect_roles || []).length > 0;
  const canProceedSales = isSalesMethodologyComplete(form.sales_methodology);

  const completedStepIds = useMemo(() => {
    const s = new Set<string>();
    if (canProceedBasics) s.add('basics');
    if (canProceedAbout) s.add('about');
    if (canProceedTarget) s.add('target');
    if (canProceedSales) s.add('sales');
    return s;
  }, [canProceedBasics, canProceedAbout, canProceedTarget, canProceedSales]);

  const stepCanProceed = (k: StepKey) => {
    if (k === 'basics') return canProceedBasics;
    if (k === 'about') return canProceedAbout;
    if (k === 'target') return canProceedTarget;
    if (k === 'sales') return canProceedSales;
    return false;
  };

  const handleSave = async () => {
    clearError();
    if (!form.company_name.trim()) return false;
    let sm = form.sales_methodology || '';
    if (sm === 'Custom') {
      sm = JSON.stringify({
        type: 'custom',
        description: customMethodologyNotes.trim(),
        mixed_methods: customMethodMix,
      });
    }
    const ok = await saveCompanyDna({ ...form, sales_methodology: sm });
    if (ok) setPrefillBannerDismissed(true);
    return ok;
  };
  const handleNext = async () => {
    if (!stepCanProceed(step)) return;
    clearError();
    const ok = await handleSave();
    if (!ok && step === 'basics') return;
    if (stepIndex < STEPS.length - 1) setStep(STEPS[stepIndex + 1].key);
  };
  const handleBack = () => {
    if (stepIndex > 0) setStep(STEPS[stepIndex - 1].key);
  };
  const handleSaveAndContinue = async () => {
    clearError();
    const ok = await handleSave();
    if (ok) router.push(paths.messaging);
  };
  const runWebsiteEnrich = async () => {
    const url = (form.company_website || '').trim();
    const name = form.company_name.trim();
    if (!url || !name) return;
    setEnrichingSite(true);
    try {
      const res = await postHatchEnrichCompany({ company_name: name, website: url });
      if (res.data) {
        setForm((prev) => ({
          ...prev,
          company_description: res.data?.description || prev.company_description,
          company_one_pager: (prev.company_one_pager || '').trim()
            ? prev.company_one_pager
            : res.data?.value_props || prev.company_one_pager,
        }));
      }
    } finally {
      setEnrichingSite(false);
    }
  };

  const dnaCoachInsight = useMemo(
    () =>
      getDnaCoachInsight({
        step,
        companyName: form.company_name,
        hasWebsite: !!form.company_website?.trim(),
        hasDescription: !!form.company_description?.trim(),
      }),
    [step, form.company_name, form.company_website, form.company_description],
  );

  const sectionNavItems = useMemo(
    () =>
      STEPS.map((s) => ({
        key: s.key,
        label: s.label,
        short: s.short,
        icon: s.icon,
        done: completedStepIds.has(s.key),
        active: s.key === step,
      })),
    [step, completedStepIds],
  );

  if (loading && !companyDna) {
    const loadingBody = (
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
    return isSetup ? loadingBody : <HatchLeadLibraryPageChrome>{loadingBody}</HatchLeadLibraryPageChrome>;
  }

  const pageBody = (
    <div className="w-full">
      <header className="mb-6 grid gap-6 lg:mb-8 lg:grid-cols-[2fr_minmax(0,1fr)] lg:items-end lg:gap-8">
        <div className="space-y-2">
          <ChapterLabel>Chapter one</ChapterLabel>
          <SetupHeadline>Define your company DNA</SetupHeadline>
          <p className="max-w-xl text-sm font-normal leading-snug text-muted-foreground">
            Tell us who you are, who you sell to, and how your team wins—so Hatch can personalize every module.
          </p>
        </div>
        <SetupChapterProgressBars activeIndex={0} className="lg:max-w-[200px] lg:justify-self-end" />
      </header>

      <div className="mb-6 lg:max-w-4xl">
        <SetupAiCoachBanner>{dnaCoachInsight}</SetupAiCoachBanner>
      </div>

      <div className={cn('mb-6 space-y-2 p-4 shadow-sm lg:hidden', HATCH_NESTED_INSET_TILE_CLASS)}>
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)]">Section</p>
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{stepIndex + 1}</span> of {STEPS.length}
        </p>
        <label htmlFor="dna-step-mobile" className="sr-only">
          Company DNA section
        </label>
        <select
          id="dna-step-mobile"
          value={step}
          onChange={(e) => setStep(e.target.value as StepKey)}
          className={cn(selectClass, 'mt-2 rounded-xl')}
        >
          {STEPS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label} — {s.short}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-[200px_1fr] lg:items-start lg:gap-8">
        <aside className="hidden w-[200px] min-w-[200px] max-w-[200px] shrink-0 lg:sticky lg:top-24 lg:block lg:self-start">
          <DnaSectionNav items={sectionNavItems} onSelect={(k) => setStep(k as StepKey)} />
        </aside>

        <div className="min-h-[600px] w-full min-w-0 lg:min-h-[70vh]">
          {error ? (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-4 py-3 text-sm text-[var(--sn-red)] shadow-sm"
            >
              {error}
            </div>
          ) : null}

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="flex w-full flex-col gap-6"
            >
              <div className={cn('mx-auto w-full max-w-4xl', DNA_MAIN_SHELL)}>
                <div
                  className="pointer-events-none absolute inset-0 opacity-[0.16] dark:opacity-[0.2]"
                  style={HATCH_HUB_AMBIENT_STYLE}
                  aria-hidden
                />
                <div className="relative space-y-6 p-5 sm:p-6">
                <div className="flex w-full shrink-0 flex-wrap items-end justify-between gap-3 border-b border-border/60 pb-4 dark:border-white/10">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)]">
                      Step {stepIndex + 1} of {STEPS.length}
                    </p>
                    <h2 className="mt-1 text-base font-semibold tracking-tight text-foreground">
                      {STEP_CONTENT[step].title}
                    </h2>
                    <p className="mt-1 text-[13px] font-normal leading-snug text-muted-foreground">
                      {STEP_CONTENT[step].subtitle}
                    </p>
                  </div>
                  {saving ? (
                    <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving
                    </span>
                  ) : companyDna && companyDna.is_prefilled !== true ? (
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">Saved</span>
                  ) : null}
                </div>

                <div className="space-y-6">
                {step === 'basics' && (
                  <>
                    {companyDna?.is_prefilled === true && !prefillBannerDismissed ? (
                      <div
                        role="status"
                        className={cn(
                          'relative rounded-xl px-4 py-3 pr-10 text-sm text-foreground shadow-sm',
                          HATCH_NESTED_INSET_TILE_CLASS,
                        )}
                      >
                        <p className="leading-snug text-muted-foreground">
                          These fields were pre-filled from your account setup. Please review and update them
                          before continuing.
                        </p>
                        <button
                          type="button"
                          onClick={() => setPrefillBannerDismissed(true)}
                          className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          aria-label="Dismiss notice"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                    <FieldGroup>
                      <DnaFieldLabel htmlFor="company_name" required>
                        Company name
                      </DnaFieldLabel>
                      <SetupSurfaceInput
                        id="company_name"
                        value={form.company_name}
                        onChange={(e) => updateField('company_name', e.target.value)}
                        placeholder="Your company name"
                        autoComplete="organization"
                      />
                    </FieldGroup>
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8">
                      <FieldGroup>
                        <DnaFieldLabel htmlFor="industry" required>
                          Industry
                        </DnaFieldLabel>
                        <SetupSurfaceInput
                          id="industry"
                          list="hatch-industry-list"
                          value={form.industry || ''}
                          onChange={(e) => updateField('industry', e.target.value)}
                          placeholder="e.g., SaaS, Healthcare"
                        />
                        <datalist id="hatch-industry-list">
                          {INDUSTRIES.map((ind) => (
                            <option key={ind} value={ind} />
                          ))}
                        </datalist>
                      </FieldGroup>
                      <FieldGroup>
                        <DnaFieldLabel htmlFor="company_size">Company size</DnaFieldLabel>
                        <SetupSurfaceSelect
                          id="company_size"
                          value={form.company_size || ''}
                          onChange={(e) => updateField('company_size', e.target.value)}
                        >
                          <option value="">Select size</option>
                          {COMPANY_SIZES.map((s) => (
                            <option key={s} value={s}>
                              {s} employees
                            </option>
                          ))}
                        </SetupSurfaceSelect>
                      </FieldGroup>
                    </div>
                    <FieldGroup>
                      <DnaFieldLabel htmlFor="company_website">
                        Website URL{' '}
                        <span className="font-normal text-xs text-muted-foreground">(optional)</span>
                      </DnaFieldLabel>
                      <SetupSurfaceInput
                        id="company_website"
                        value={form.company_website || ''}
                        onChange={(e) => updateField('company_website', e.target.value)}
                        onBlur={runWebsiteEnrich}
                        placeholder="https://yourcompany.com"
                        inputMode="url"
                      />
                      {enrichingSite ? (
                        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Fetching company intel…
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-muted-foreground">
                          
                        </p>
                      )}
                    </FieldGroup>
                  </>
                )}

                {step === 'about' && (
                  <>
                    <FieldGroup>
                      <DnaFieldLabel>
                        Upload company doc{' '}
                        <span className="font-normal text-xs text-muted-foreground">(optional)</span>
                      </DnaFieldLabel>
                      <CompanyDocInput
                        disabled={saving}
                        onExtractedText={(text) =>
                          setForm((prev) => ({
                            ...prev,
                            company_one_pager: text,
                            company_description: (prev.company_description || '').trim()
                              ? prev.company_description
                              : text.slice(0, 2000),
                          }))
                        }
                      />
                    </FieldGroup>
                    <FieldGroup>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <DnaFieldLabel htmlFor="company_description" required>
                          What does your company do?
                        </DnaFieldLabel>
                        <HatchSetupAiActionButton
                          label="Improve with AI"
                          loadingLabel="Improving…"
                          loading={improvingField === 'desc'}
                          onClick={async () => {
                            const t = (form.company_description || '').trim();
                            if (!t) return;
                            setImprovingField('desc');
                            const res = await postHatchImproveText({
                              text: t,
                              context: 'Company DNA description',
                            });
                            setImprovingField(null);
                            if (res.data?.improved) updateField('company_description', res.data.improved);
                          }}
                        />
                      </div>
                      <SetupSurfaceTextarea
                        id="company_description"
                        value={form.company_description || ''}
                        onChange={(e) => updateField('company_description', e.target.value)}
                        placeholder="Briefly describe what your company does..."
                        rows={4}
                      />
                    </FieldGroup>
                    <FieldGroup>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <DnaFieldLabel htmlFor="company_one_pager">What makes you different?</DnaFieldLabel>
                        <HatchSetupAiActionButton
                          label="Improve with AI"
                          loadingLabel="Improving…"
                          loading={improvingField === 'onepager'}
                          onClick={async () => {
                            const t = (form.company_one_pager || '').trim();
                            if (!t) return;
                            setImprovingField('onepager');
                            const res = await postHatchImproveText({
                              text: t,
                              context: 'Core value proposition',
                            });
                            setImprovingField(null);
                            if (res.data?.improved) updateField('company_one_pager', res.data.improved);
                          }}
                        />
                      </div>
                      <SetupSurfaceTextarea
                        id="company_one_pager"
                        value={form.company_one_pager || ''}
                        onChange={(e) => updateField('company_one_pager', e.target.value)}
                        placeholder="Core value proposition — what makes you the obvious choice?"
                        rows={4}
                      />
                    </FieldGroup>
                  </>
                )}

                {step === 'target' && (
                  <>
                    <FieldGroup>
                      <DnaFieldLabel required>Target roles &amp; industries</DnaFieldLabel>
                      <DynamicListInput
                        items={form.prospect_roles || []}
                        onChange={(roles) => updateField('prospect_roles', roles)}
                        placeholder="Add a role (e.g., CTO, VP Sales)..."
                        maxItems={10}
                      />
                    </FieldGroup>
                    <FieldGroup>
                      <DnaFieldLabel htmlFor="icp_description" required>
                        Ideal customer profile (ICP)
                      </DnaFieldLabel>
                      <SetupSurfaceTextarea
                        id="icp_description"
                        value={form.icp_description || ''}
                        onChange={(e) => updateField('icp_description', e.target.value)}
                        placeholder="Describe your ideal customer — pain points, triggers, company traits..."
                        rows={4}
                      />
                    </FieldGroup>
                    <FieldGroup>
                      <DnaFieldLabel htmlFor="prospect_company_size_range">Target company size</DnaFieldLabel>
                      <SetupSurfaceSelect
                        id="prospect_company_size_range"
                        value={form.prospect_company_size_range || ''}
                        onChange={(e) => updateField('prospect_company_size_range', e.target.value)}
                        className="max-w-xs"
                      >
                        <option value="">Select target size</option>
                        {PROSPECT_SIZES.map((s) => (
                          <option key={s} value={s}>
                            {s} employees
                          </option>
                        ))}
                      </SetupSurfaceSelect>
                    </FieldGroup>
                  </>
                )}

                {step === 'sales' && (
                  <>
                    <FieldGroup>
                      <DnaFieldLabel htmlFor="sales_methodology" required>
                        Sales methodology
                      </DnaFieldLabel>
                      <SetupSurfaceSelect
                        id="sales_methodology"
                        value={getMethodologySelectValue(form.sales_methodology)}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === 'Custom') {
                            updateField('sales_methodology', 'Custom');
                          } else {
                            updateField('sales_methodology', v);
                          }
                        }}
                        className="max-w-md"
                      >
                        <option value="">Select methodology</option>
                        {METHODOLOGY_SELECT_VALUES.map((m) => (
                          <option key={m} value={m}>
                            {METHODOLOGY_OPTION_LABELS[m] ?? m}
                          </option>
                        ))}
                      </SetupSurfaceSelect>
                      <p className="text-xs text-muted-foreground">
                        Many teams blend frameworks (e.g. discovery questions from one method, qualification
                        from another). Choose <span className="font-medium text-foreground">Custom / mixed</span>{' '}
                        to describe your real process.
                      </p>
                      {getMethodologySelectValue(form.sales_methodology) === 'Custom' ? (
                        <div className="mt-3 space-y-2">
                          <DnaFieldLabel htmlFor="sales_methodology_custom" required>
                            Describe your approach
                          </DnaFieldLabel>
                          <SetupSurfaceTextarea
                            id="sales_methodology_custom"
                            value={getCustomMethodologyDetail(form.sales_methodology)}
                            onChange={(e) =>
                              updateField('sales_methodology', buildCustomMethodology(e.target.value))
                            }
                            placeholder="e.g. SPIN-style questions early, Challenger-style teaching in demos, MEDDIC for enterprise deals…"
                            rows={4}
                          />
                          <p className="text-xs text-muted-foreground">
                            At least {CUSTOM_METHODOLOGY_MIN_LENGTH} characters so Hatch can personalize
                            coaching. Continue stays disabled until this is filled.
                          </p>
                        </div>
                      ) : null}
                    </FieldGroup>
                    {form.sales_methodology === 'Custom' && (
                      <>
                        <FieldGroup>
                          <DnaFieldLabel htmlFor="custom_methodology_desc">
                            Describe your sales methodology or blend
                          </DnaFieldLabel>
                          <SetupSurfaceTextarea
                            id="custom_methodology_desc"
                            value={customMethodologyNotes}
                            onChange={(e) => setCustomMethodologyNotes(e.target.value)}
                            placeholder="e.g. Challenger for discovery + internal MEDDIC for forecasting…"
                            rows={4}
                          />
                        </FieldGroup>
                        <FieldGroup>
                          <DnaFieldLabel>Frameworks you mix (optional)</DnaFieldLabel>
                          <div className="flex flex-wrap gap-2">
                            {['SPIN Selling', 'Challenger', 'Consultative', 'MEDDIC', 'Sandler', 'Solution Selling', 'Inbound'].map(
                              (name) => {
                                const on = customMethodMix.includes(name);
                                return (
                                  <button
                                    key={name}
                                    type="button"
                                    onClick={() =>
                                      setCustomMethodMix((prev) =>
                                        on ? prev.filter((x) => x !== name) : [...prev, name],
                                      )
                                    }
                                    className={cn(
                                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                                      on
                                        ? 'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] text-[var(--sn-red)]'
                                        : 'border-border/70 bg-muted/30 text-muted-foreground hover:bg-muted/50 dark:border-white/10',
                                    )}
                                  >
                                    {name}
                                  </button>
                                );
                              },
                            )}
                          </div>
                        </FieldGroup>
                      </>
                    )}
                    <div
                      className={cn(
                        'rounded-xl border border-border bg-card p-5 shadow-sm',
                      )}
                    >
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)]">
                            AI insights
                          </p>
                          <p className="mt-1 text-sm font-semibold text-foreground">Coaching &amp; objections</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Objections and coaching notes from your saved profile.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="shrink-0 gap-2 rounded-xl border-border/70 dark:border-white/10"
                          onClick={async () => {
                            clearError();
                            await generateInsights();
                          }}
                          disabled={
                            generatingInsights ||
                            !companyDna ||
                            companyDna.is_prefilled === true
                          }
                        >
                          {generatingInsights ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Sparkles className="h-4 w-4" />
                          )}
                          {generatingInsights ? 'Generating…' : 'Generate'}
                        </Button>
                      </div>
                      {!companyDna || companyDna.is_prefilled === true ? (
                        <p className="text-sm text-muted-foreground">
                          Save your Company DNA first to generate insights.
                        </p>
                      ) : (
                        <InsightsDisplay
                          objections={companyDna?.ai_generated_objections || null}
                          insights={companyDna?.ai_insights || null}
                        />
                      )}
                    </div>
                    <p
                      className={cn(
                        'rounded-xl px-4 py-3 text-xs leading-relaxed text-muted-foreground shadow-sm',
                        HATCH_NESTED_INSET_TILE_CLASS,
                      )}
                    >
                      Add product messaging in{' '}
                      <Link
                        href={paths.messaging}
                        className="font-medium text-foreground underline-offset-2 hover:underline"
                      >
                        Product &amp; messaging
                      </Link>{' '}
                      after saving.
                    </p>
                  </>
                )}
                </div>
                </div>
              </div>

              <div className={DNA_FOOTER_BAR}>
                <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" asChild>
                  <Link href={paths.dashboard}>Dashboard</Link>
                </Button>
                <div className="flex flex-wrap justify-end gap-2">
                  {stepIndex > 0 ? (
                    <Button variant="outline" className="gap-1.5 rounded-xl" onClick={handleBack}>
                      <ChevronLeft className="h-4 w-4" />
                      Back
                    </Button>
                  ) : null}
                  {stepIndex < STEPS.length - 1 ? (
                    <Button
                      className="gap-1.5 rounded-xl"
                      onClick={handleNext}
                      disabled={saving || !stepCanProceed(step)}
                    >
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {saving ? 'Saving…' : 'Continue'}
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      className="gap-2 rounded-xl"
                      onClick={handleSaveAndContinue}
                      disabled={saving || !canProceedSales}
                    >
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {saving ? 'Saving…' : 'Save & continue'}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );

  return isSetup ? pageBody : <HatchLeadLibraryPageChrome>{pageBody}</HatchLeadLibraryPageChrome>;
}
