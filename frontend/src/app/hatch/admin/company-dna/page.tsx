'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Sparkles, ChevronRight, ChevronLeft, ArrowRight, X } from 'lucide-react';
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
  HatchSetupFieldGroup as FieldGroup,
  HatchSetupAiActionButton,
} from '@/features/hatch-admin/components/hatchSetupFormPrimitives';
import {
  ChapterLabel,
  SetupHeadline,
  DnaStepTabNav,
  DnaFormSection,
  DnaLiveAiTips,
  SetupSurfaceInput,
  SetupSurfaceTextarea,
  SetupSurfaceSelect,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getDnaCoachInsight, getDnaLiveAiTipLines } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { cn } from '@/lib/utils';
import { HATCH_NESTED_INSET_TILE_CLASS } from '@/components/hatch/hatchUiTokens';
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
  { key: 'basics', label: 'Basics', short: 'Name & industry' },
  { key: 'about', label: 'About', short: 'Story & docs' },
  { key: 'target', label: 'Target', short: 'ICP & roles' },
  { key: 'sales', label: 'Sales & AI', short: 'Method & insights' },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

const STEP_CONTENT: Record<StepKey, { title: string; subtitle: string }> = {
  basics: { title: 'Company basics', subtitle: 'Name, industry, size, and website.' },
  about: { title: 'About your company', subtitle: 'Describe what you do and what makes you different.' },
  target: { title: 'Your ideal buyer', subtitle: 'Define the roles and companies your team sells to.' },
  sales: { title: 'Sales approach & AI', subtitle: 'Your methodology and AI-generated coaching insights.' },
};

/** Match Hatch dashboard / overview: full canvas band (SnHatchPageCanvas max ~1380px), not a narrow column. */
const DNA_CONTENT_MAX = 'max-w-7xl';

const DNA_MAIN_SHELL = cn(
  'relative z-0 w-full overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm',
  'dark:border-white/[0.08] dark:shadow-[0_24px_56px_-32px_rgba(0,0,0,0.55)]',
);
const DNA_FOOTER_BAR = cn(
  'mx-auto flex w-full flex-col-reverse gap-3 rounded-2xl border border-border/60 bg-card/90 px-5 py-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between',
  'dark:border-white/[0.07] dark:bg-card/80',
  DNA_CONTENT_MAX,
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

  const dnaLiveTipLines = useMemo(
    () =>
      getDnaLiveAiTipLines({
        step,
        companyName: form.company_name,
        industry: form.industry || '',
        companyWebsite: form.company_website || '',
        companyDescription: form.company_description || '',
        companyOnePager: form.company_one_pager || '',
        icpDescription: form.icp_description || '',
        prospectRolesCount: (form.prospect_roles || []).length,
        salesMethodology: form.sales_methodology || '',
      }),
    [
      step,
      form.company_name,
      form.industry,
      form.company_website,
      form.company_description,
      form.company_one_pager,
      form.icp_description,
      form.prospect_roles,
      form.sales_methodology,
    ],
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
    <div className={cn('mx-auto w-full', DNA_CONTENT_MAX)}>
      <header className="mb-8 space-y-3">
        <ChapterLabel>Company setup</ChapterLabel>
        <SetupHeadline className="text-balance text-[1.625rem] font-semibold sm:text-[1.75rem]">
          Define your company DNA
        </SetupHeadline>
        <p className="max-w-3xl text-[15px] font-normal leading-relaxed text-muted-foreground">
          Tell us who you are, who you sell to, and how your team wins—so Hatch can personalize every module.
        </p>
      </header>

      <div className="mb-6">
        <SetupAiCoachBanner>{dnaCoachInsight}</SetupAiCoachBanner>
      </div>

      <DnaStepTabNav
        steps={STEPS.map((s) => ({ key: s.key, label: s.label }))}
        activeKey={step}
        onStepChange={(k) => setStep(k as StepKey)}
        className="mb-8 border-b border-border/60 dark:border-white/[0.06]"
      />

      <div className="min-h-[560px] w-full min-w-0 pb-4 sm:min-h-[65vh]">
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
              <div className={DNA_MAIN_SHELL}>
                <div className="relative space-y-5 p-5 sm:p-6">
                <div className="flex w-full flex-wrap items-start justify-between gap-4 border-b border-border/50 pb-6 dark:border-white/[0.06]">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                      {STEP_CONTENT[step].title}
                    </h2>
                    <p className="text-[14px] font-normal leading-relaxed text-muted-foreground">
                      {STEP_CONTENT[step].subtitle}
                    </p>
                  </div>
                  {saving ? (
                    <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving
                    </span>
                  ) : companyDna && companyDna.is_prefilled !== true ? (
                    <span className="shrink-0 rounded-full border border-border/60 bg-muted/30 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground dark:border-white/[0.08]">
                      Saved
                    </span>
                  ) : null}
                </div>

                <div className="space-y-5">
                <DnaLiveAiTips lines={dnaLiveTipLines} />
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
                    <DnaFormSection
                      variant="attention"
                      icon="lightbulb"
                      title="Start here — required"
                      subtitle="Used to label personas, emails, and practice scenarios."
                    >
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
                      <FieldGroup>
                        <DnaFieldLabel htmlFor="industry" required>
                          Industry
                        </DnaFieldLabel>
                        <SetupSurfaceInput
                          id="industry"
                          list="hatch-industry-list"
                          value={form.industry || ''}
                          onChange={(e) => updateField('industry', e.target.value)}
                          placeholder="e.g., Automotive, SaaS"
                        />
                        <datalist id="hatch-industry-list">
                          {INDUSTRIES.map((ind) => (
                            <option key={ind} value={ind} />
                          ))}
                        </datalist>
                      </FieldGroup>
                    </DnaFormSection>
                    <DnaFormSection
                      variant="optional"
                      icon="sparkles"
                      title="Optional — enriches AI"
                      subtitle="Benchmarking and a quick public blurb when you add a URL."
                    >
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <FieldGroup>
                          <DnaFieldLabel htmlFor="company_size" optional>
                            Company size
                          </DnaFieldLabel>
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
                        <FieldGroup>
                          <DnaFieldLabel htmlFor="company_website" optional>
                            Website URL
                          </DnaFieldLabel>
                          <SetupSurfaceInput
                            id="company_website"
                            value={form.company_website || ''}
                            onChange={(e) => updateField('company_website', e.target.value)}
                            onBlur={runWebsiteEnrich}
                            placeholder="https://…"
                            inputMode="url"
                          />
                          {enrichingSite ? (
                            <p className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Fetching public context…
                            </p>
                          ) : null}
                        </FieldGroup>
                      </div>
                    </DnaFormSection>
                  </>
                )}

                {step === 'about' && (
                  <>
                    <DnaFormSection
                      variant="optional"
                      icon="sparkles"
                      title="Optional shortcut"
                      subtitle="Drop a deck or one-pager — we’ll pull text into the fields below."
                    >
                      <FieldGroup>
                        <DnaFieldLabel optional>Upload company doc</DnaFieldLabel>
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
                    </DnaFormSection>
                    <DnaFormSection
                      variant="attention"
                      icon="lightbulb"
                      title="What you do"
                      subtitle="Voice drills quote this — keep it concrete (buyer + outcome)."
                    >
                      <FieldGroup>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <DnaFieldLabel htmlFor="company_description" required>
                            What does your company do?
                          </DnaFieldLabel>
                          <HatchSetupAiActionButton
                            label="Polish with AI"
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
                          rows={3}
                        />
                      </FieldGroup>
                    </DnaFormSection>
                    <DnaFormSection
                      variant="optional"
                      icon="sparkles"
                      title="Why you win"
                      subtitle="Optional — sharpens objection handling and differentiation in scenarios."
                    >
                      <FieldGroup>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <DnaFieldLabel htmlFor="company_one_pager" optional>
                            What makes you different?
                          </DnaFieldLabel>
                          <HatchSetupAiActionButton
                            label="Polish with AI"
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
                          rows={3}
                        />
                      </FieldGroup>
                    </DnaFormSection>
                  </>
                )}

                {step === 'target' && (
                  <>
                    <DnaFormSection
                      variant="attention"
                      icon="lightbulb"
                      title="Ideal buyer"
                      subtitle="Titles and ICP drive who shows up in simulations."
                    >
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
                          rows={3}
                        />
                      </FieldGroup>
                    </DnaFormSection>
                    <DnaFormSection
                      variant="optional"
                      icon="sparkles"
                      title="Deal size signal"
                      subtitle="Optional — aligns scenarios to the accounts your reps actually run."
                    >
                      <FieldGroup>
                        <DnaFieldLabel htmlFor="prospect_company_size_range" optional>
                          Target company size
                        </DnaFieldLabel>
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
                    </DnaFormSection>
                  </>
                )}

                {step === 'sales' && (
                  <>
                    <DnaFormSection
                      variant="attention"
                      icon="lightbulb"
                      title="How your team sells"
                      subtitle="Coaching and drills align to the motion you pick."
                    >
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
                        <p className="text-[12px] leading-relaxed text-muted-foreground">
                          Many teams blend frameworks. Choose{' '}
                          <span className="font-medium text-foreground">Custom / mixed</span> to describe your
                          real process.
                        </p>
                        {getMethodologySelectValue(form.sales_methodology) === 'Custom' ? (
                          <div className="mt-2 space-y-2">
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
                              rows={3}
                            />
                            <p className="text-[11px] text-muted-foreground">
                              At least {CUSTOM_METHODOLOGY_MIN_LENGTH} characters to personalize coaching.
                            </p>
                          </div>
                        ) : null}
                      </FieldGroup>
                    </DnaFormSection>
                    {form.sales_methodology === 'Custom' && (
                      <DnaFormSection
                        variant="optional"
                        icon="sparkles"
                        title="Customize your blend"
                        subtitle="Optional detail — helps the AI mirror your vocabulary."
                      >
                        <FieldGroup>
                          <DnaFieldLabel htmlFor="custom_methodology_desc">
                            Describe your sales methodology or blend
                          </DnaFieldLabel>
                          <SetupSurfaceTextarea
                            id="custom_methodology_desc"
                            value={customMethodologyNotes}
                            onChange={(e) => setCustomMethodologyNotes(e.target.value)}
                            placeholder="e.g. Challenger for discovery + internal MEDDIC for forecasting…"
                            rows={3}
                          />
                        </FieldGroup>
                        <FieldGroup>
                          <DnaFieldLabel optional>Frameworks you mix</DnaFieldLabel>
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
                                      'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                                      on
                                        ? 'border-foreground/25 bg-muted/80 text-foreground shadow-sm dark:border-white/20 dark:bg-white/[0.08]'
                                        : 'border-border/70 bg-muted/20 text-muted-foreground hover:bg-muted/45 dark:border-white/10',
                                    )}
                                  >
                                    {name}
                                  </button>
                                );
                              },
                            )}
                          </div>
                        </FieldGroup>
                      </DnaFormSection>
                    )}
                    <DnaFormSection
                      variant="ai"
                      icon="sparkles"
                      title="Coaching & objections"
                      subtitle="Generate after save — pulls from your profile and methodology."
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <p className="max-w-md text-[12px] leading-relaxed text-muted-foreground">
                          Objections and talk tracks update here when you run generate.
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="shrink-0 gap-2 rounded-lg border-border/70 dark:border-white/10"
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
                        <p className="text-[13px] text-muted-foreground">
                          Save your Company DNA first to generate insights.
                        </p>
                      ) : (
                        <InsightsDisplay
                          objections={companyDna?.ai_generated_objections || null}
                          insights={companyDna?.ai_insights || null}
                        />
                      )}
                    </DnaFormSection>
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
  );

  return isSetup ? pageBody : <HatchLeadLibraryPageChrome>{pageBody}</HatchLeadLibraryPageChrome>;
}
