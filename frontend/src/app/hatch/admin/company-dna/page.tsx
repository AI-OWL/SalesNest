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
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { InsightsDisplay } from '@/features/hatch-admin/components/InsightsDisplay';
import type { CompanyDnaInput } from '@/features/hatch-admin/api';
import {
  postHatchEnrichCompany,
  postHatchImproveText,
  startCompanyDnaDeepResearch,
  getCompanyDnaResearchStatus,
} from '@/features/hatch-admin/api';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';
import { DnaFieldLabel } from '@/features/hatch-admin/components/DnaFieldLabel';
import { CompanyDocInput } from '@/features/hatch-admin/components/CompanyDocInput';
import { SectorSelector } from '@/components/hatch/SectorSelector';
import { CompanyIntelligenceReportView } from '@/features/hatch-admin/components/CompanyIntelligenceReport';

const COMPANY_SIZES = ['1-10','11-50','51-200','201-500','501-1000','1000+'];
const PROSPECT_SIZES = ['1-10','11-50','51-200','201-1000','1001-5000','5000+'];
const INDUSTRIES = ['SaaS','Healthcare','Financial Services','Manufacturing','Retail','Automotive','Real Estate','Professional Services','Education','Government','Energy','Logistics','Other'];
const METHODOLOGIES = ['MEDDIC','Challenger Sale','SPIN Selling','Sandler','Solution Selling','Custom'];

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

const inputClass = 'flex h-11 w-full rounded-xl border border-input bg-background px-4 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors';
const textareaClass = 'flex min-h-[100px] w-full rounded-xl border border-input bg-background px-4 py-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors resize-y';
const selectClass = 'flex h-11 w-full rounded-xl border border-input bg-background px-4 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer';

function FieldGroup({ children }: { children: React.ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

function AiImproveButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:border-primary/30 hover:bg-primary/[0.04] hover:text-primary disabled:opacity-40">
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
      {loading ? 'Improving…' : 'Improve with AI'}
    </button>
  );
}

export default function CompanyDnaPage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { companyDna, loading, saving, generatingInsights, error, fetchCompanyDna, saveCompanyDna, generateInsights, clearError } = useHatchAdminStore();

  const [step, setStep] = useState<StepKey>('basics');
  const [enrichingSite, setEnrichingSite] = useState(false);
  const [improvingField, setImprovingField] = useState<'desc' | 'onepager' | null>(null);
  const [researchTaskId, setResearchTaskId] = useState<string | null>(null);
  const [researchPhase, setResearchPhase] = useState<'idle' | 'pending' | 'running' | 'complete' | 'failed'>('idle');
  const [researchError, setResearchError] = useState<string | null>(null);
  const [form, setForm] = useState<CompanyDnaInput>({
    company_name: '', sector_id: '', industry: '', company_size: '', company_one_pager: '',
    company_description: '', company_website: '', prospect_roles: [],
    icp_description: '', prospect_company_size_range: '', sales_methodology: '',
  });

  useEffect(() => { fetchCompanyDna(); }, [fetchCompanyDna]);

  useEffect(() => {
    if (!researchTaskId) return;
    let cancelled = false;
    const tick = async () => {
      const st = await getCompanyDnaResearchStatus(researchTaskId);
      if (cancelled) return;
      if (st.error) {
        setResearchError(st.error);
        setResearchTaskId(null);
        setResearchPhase('failed');
        return;
      }
      const status = st.data?.status ?? 'pending';
      setResearchPhase(status);
      if (status === 'failed') {
        setResearchError(st.data?.error || 'Research failed');
        setResearchTaskId(null);
        return;
      }
      if (status === 'complete') {
        setResearchTaskId(null);
        setResearchPhase('idle');
        await fetchCompanyDna();
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 2500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [researchTaskId, fetchCompanyDna]);
  useEffect(() => {
    if (companyDna) {
      setForm({
        company_name: companyDna.company_name || '',
        sector_id: companyDna.sector_id || '',
        industry: companyDna.industry || '',
        company_size: companyDna.company_size || '',
        company_one_pager: companyDna.company_one_pager || '',
        company_description: companyDna.company_description || '',
        company_website: companyDna.company_website || '',
        prospect_roles: companyDna.prospect_roles || [],
        icp_description: companyDna.icp_description || '',
        prospect_company_size_range: companyDna.prospect_company_size_range || '',
        sales_methodology: companyDna.sales_methodology || '',
      });
    }
  }, [companyDna]);

  const updateField = (field: keyof CompanyDnaInput, value: string | string[]) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const StepIcon = STEPS[stepIndex]?.icon ?? Building2;

  const canProceedBasics =
    form.company_name.trim().length > 0 &&
    (form.sector_id || '').trim().length > 0 &&
    (form.industry || '').trim().length > 0;
  const canProceedAbout = (form.company_description || '').trim().length > 0;
  const canProceedTarget = (form.icp_description || '').trim().length > 0 && (form.prospect_roles || []).length > 0;
  const canProceedSales = (form.sales_methodology || '').trim().length > 0;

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

  const handleSave = async () => { clearError(); if (!form.company_name.trim()) return false; return saveCompanyDna(form); };
  const handleNext = async () => {
    if (!stepCanProceed(step)) return;
    clearError();
    const ok = await handleSave();
    if (!ok && step === 'basics') return;
    if (stepIndex < STEPS.length - 1) setStep(STEPS[stepIndex + 1].key);
  };
  const handleBack = () => { if (stepIndex > 0) setStep(STEPS[stepIndex - 1].key); };
  const handleSaveAndContinue = async () => {
    clearError();
    const ok = await handleSave();
    if (ok) router.push(paths.messaging);
  };
  const intelReport = (companyDna?.ai_insights as Record<string, unknown> | null)?.company_intelligence_report as
    | Record<string, unknown>
    | undefined;

  const startDeepResearch = async () => {
    setResearchError(null);
    const res = await startCompanyDnaDeepResearch();
    if (res.error || !res.data?.task_id) {
      setResearchError(res.error || 'Could not start research');
      setResearchPhase('failed');
      return;
    }
    setResearchPhase('running');
    setResearchTaskId(res.data.task_id);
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
          company_one_pager: (prev.company_one_pager || '').trim() ? prev.company_one_pager : res.data?.value_props || prev.company_one_pager,
        }));
      }
    } finally { setEnrichingSite(false); }
  };

  if (loading && !companyDna) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-16">
      {/* Mobile: one compact control (avoids a second full-width horizontal stepper under setup progress) */}
      <div className="mb-4 space-y-2 lg:hidden">
        <p className="text-xs text-muted-foreground">
          Section <span className="font-medium text-foreground">{stepIndex + 1}</span> of {STEPS.length}
        </p>
        <label htmlFor="dna-step-mobile" className="sr-only">
          Company DNA section
        </label>
        <select
          id="dna-step-mobile"
          value={step}
          onChange={(e) => setStep(e.target.value as StepKey)}
          className={selectClass}
        >
          {STEPS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label} — {s.short}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-8 lg:grid-cols-[min(13.5rem,34%)_minmax(0,1fr)] lg:items-start lg:gap-10">
        <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
          <p className="mb-3 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Company DNA sections
          </p>
          <nav className="space-y-1" aria-label="Company DNA sections">
            {STEPS.map((s, i) => {
              const done = completedStepIds.has(s.key);
              const active = s.key === step;
              const Icon = s.icon;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStep(s.key)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-primary/35 bg-primary/[0.06] shadow-sm'
                      : 'border-transparent hover:bg-muted/50',
                    done && !active && 'opacity-95'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold',
                      done
                        ? 'bg-success/15 text-success'
                        : active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="flex items-center gap-2 font-medium text-foreground">
                      <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
                      {s.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{s.short}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive"
            >
              {error}
            </div>
          ) : null}

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
            >
              <div className="border-b border-border/70 px-5 py-4 sm:px-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary lg:hidden">
                    <StepIcon className="h-4 w-4" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                      {STEP_CONTENT[step].title}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">{STEP_CONTENT[step].subtitle}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-5 sm:p-6">

            {step === 'basics' && (
              <>
                <FieldGroup>
                  <DnaFieldLabel htmlFor="company_name" required>Company name</DnaFieldLabel>
                  <Input id="company_name" className={inputClass} value={form.company_name}
                    onChange={(e) => updateField('company_name', e.target.value)} placeholder="Your company name" />
                </FieldGroup>
                <SectorSelector
                  idPrefix="company-dna"
                  value={form.sector_id || ''}
                  onChange={(v) => updateField('sector_id', v)}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldGroup>
                    <DnaFieldLabel htmlFor="industry" required>Industry</DnaFieldLabel>
                    <Input id="industry" className={inputClass} list="hatch-industry-list"
                      value={form.industry || ''} onChange={(e) => updateField('industry', e.target.value)}
                      placeholder="e.g., SaaS, Healthcare" />
                    <datalist id="hatch-industry-list">
                      {INDUSTRIES.map((ind) => <option key={ind} value={ind} />)}
                    </datalist>
                  </FieldGroup>
                  <FieldGroup>
                    <DnaFieldLabel htmlFor="company_size">Company size</DnaFieldLabel>
                    <select id="company_size" value={form.company_size || ''}
                      onChange={(e) => updateField('company_size', e.target.value)} className={selectClass}>
                      <option value="">Select size</option>
                      {COMPANY_SIZES.map((s) => <option key={s} value={s}>{s} employees</option>)}
                    </select>
                  </FieldGroup>
                </div>
                <FieldGroup>
                  <DnaFieldLabel htmlFor="company_website">Website URL <span className="font-normal text-xs text-muted-foreground">(optional)</span></DnaFieldLabel>
                  <Input id="company_website" className={inputClass} value={form.company_website || ''}
                    onChange={(e) => updateField('company_website', e.target.value)}
                    onBlur={runWebsiteEnrich} placeholder="https://yourcompany.com" />
                  {enrichingSite
                    ? <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Fetching company intel…</p>
                    : <p className="text-xs text-muted-foreground">Leaving this field auto-fills your description from the web.</p>
                  }
                </FieldGroup>
              </>
            )}

            {step === 'about' && (
              <>
                <FieldGroup>
                  <DnaFieldLabel>Upload company doc <span className="font-normal text-xs text-muted-foreground">(optional)</span></DnaFieldLabel>
                  <CompanyDocInput disabled={saving} onExtractedText={(text) =>
                    setForm((prev) => ({
                      ...prev, company_one_pager: text,
                      company_description: (prev.company_description || '').trim() ? prev.company_description : text.slice(0, 2000),
                    }))
                  } />
                </FieldGroup>
                <FieldGroup>
                  <div className="flex items-center justify-between gap-2">
                    <DnaFieldLabel htmlFor="company_description" required>What does your company do?</DnaFieldLabel>
                    <AiImproveButton loading={improvingField === 'desc'} onClick={async () => {
                      const t = (form.company_description || '').trim(); if (!t) return;
                      setImprovingField('desc');
                      const res = await postHatchImproveText({ text: t, context: 'Company DNA description' });
                      setImprovingField(null);
                      if (res.data?.improved) updateField('company_description', res.data.improved);
                    }} />
                  </div>
                  <textarea id="company_description" value={form.company_description || ''}
                    onChange={(e) => updateField('company_description', e.target.value)}
                    placeholder="Briefly describe what your company does..." rows={3} className={textareaClass} />
                </FieldGroup>
                <FieldGroup>
                  <div className="flex items-center justify-between gap-2">
                    <DnaFieldLabel htmlFor="company_one_pager">What makes you different?</DnaFieldLabel>
                    <AiImproveButton loading={improvingField === 'onepager'} onClick={async () => {
                      const t = (form.company_one_pager || '').trim(); if (!t) return;
                      setImprovingField('onepager');
                      const res = await postHatchImproveText({ text: t, context: 'Core value proposition' });
                      setImprovingField(null);
                      if (res.data?.improved) updateField('company_one_pager', res.data.improved);
                    }} />
                  </div>
                  <textarea id="company_one_pager" value={form.company_one_pager || ''}
                    onChange={(e) => updateField('company_one_pager', e.target.value)}
                    placeholder="Core value proposition — what makes you the obvious choice?" rows={3} className={textareaClass} />
                </FieldGroup>
              </>
            )}

            {step === 'target' && (
              <>
                <FieldGroup>
                  <DnaFieldLabel required>Target roles &amp; industries</DnaFieldLabel>
                  <DynamicListInput items={form.prospect_roles || []}
                    onChange={(roles) => updateField('prospect_roles', roles)}
                    placeholder="Add a role (e.g., CTO, VP Sales)..." maxItems={10} />
                </FieldGroup>
                <FieldGroup>
                  <DnaFieldLabel htmlFor="icp_description" required>Ideal customer profile (ICP)</DnaFieldLabel>
                  <textarea id="icp_description" value={form.icp_description || ''}
                    onChange={(e) => updateField('icp_description', e.target.value)}
                    placeholder="Describe your ideal customer — pain points, triggers, company traits..." rows={3} className={textareaClass} />
                </FieldGroup>
                <FieldGroup>
                  <DnaFieldLabel htmlFor="prospect_company_size_range">Target company size</DnaFieldLabel>
                  <select id="prospect_company_size_range" value={form.prospect_company_size_range || ''}
                    onChange={(e) => updateField('prospect_company_size_range', e.target.value)} className={cn(selectClass, 'max-w-xs')}>
                    <option value="">Select target size</option>
                    {PROSPECT_SIZES.map((s) => <option key={s} value={s}>{s} employees</option>)}
                  </select>
                </FieldGroup>
              </>
            )}

            {step === 'sales' && (
              <>
                <FieldGroup>
                  <DnaFieldLabel htmlFor="sales_methodology" required>Sales methodology</DnaFieldLabel>
                  <select id="sales_methodology" value={form.sales_methodology || ''}
                    onChange={(e) => updateField('sales_methodology', e.target.value)} className={cn(selectClass, 'max-w-xs')}>
                    <option value="">Select methodology</option>
                    {METHODOLOGIES.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </FieldGroup>
                <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">Deep company intelligence</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Web-grounded research saved to your DNA for Hatch, scenarios, and owner reporting.
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="shrink-0 gap-2"
                      onClick={() => void startDeepResearch()}
                      disabled={!companyDna || Boolean(researchTaskId)}
                    >
                      {researchPhase === 'running' || researchTaskId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <TrendingUp className="h-4 w-4" />
                      )}
                      {researchTaskId ? 'Research running…' : 'Run deep research'}
                    </Button>
                  </div>
                  {researchError ? (
                    <p className="mt-2 text-xs text-destructive" role="alert">
                      {researchError}
                    </p>
                  ) : null}
                  <div className="mt-4 rounded-lg border border-border/50 bg-background/60 p-3">
                    {intelReport && Object.keys(intelReport).length > 0 ? (
                      <CompanyIntelligenceReportView report={intelReport} />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No intelligence report yet. Save DNA, then run deep research (typically 1–3 minutes).
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <p className="text-sm font-medium text-foreground">AI coaching insights</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Objections and coaching notes from your saved profile.</p>
                    </div>
                    <Button variant="outline" size="sm" className="shrink-0 gap-2"
                      onClick={async () => { clearError(); await generateInsights(); }}
                      disabled={generatingInsights || !companyDna}>
                      {generatingInsights ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      {generatingInsights ? 'Generating…' : 'Generate'}
                    </Button>
                  </div>
                  {!companyDna
                    ? <p className="text-sm text-muted-foreground">Save your Company DNA first to generate insights.</p>
                    : <InsightsDisplay objections={companyDna?.ai_generated_objections || null} insights={companyDna?.ai_insights || null} />
                  }
                </div>
                <p className="text-xs text-muted-foreground rounded-xl border border-border/50 bg-muted/20 px-4 py-3">
                  Add product messaging in{' '}
                  <Link href={paths.messaging} className="font-medium text-primary hover:underline underline-offset-2">Product context</Link>
                  {' '}after saving.
                </p>
              </>
            )}

              </div>

              <div className="flex flex-col gap-3 border-t border-border/70 bg-muted/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  {stepIndex > 0 ? (
                    <Button variant="outline" onClick={handleBack} className="gap-1.5">
                      <ChevronLeft className="h-4 w-4" />
                      Back
                    </Button>
                  ) : null}
                  {stepIndex < STEPS.length - 1 ? (
                    <Button onClick={handleNext} disabled={saving || !stepCanProceed(step)} className="gap-1.5">
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {saving ? 'Saving…' : 'Save & next'}
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button onClick={handleSaveAndContinue} disabled={saving || !canProceedSales} className="gap-2">
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {saving ? 'Saving…' : 'Save & continue'}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <Button variant="ghost" size="sm" className="text-muted-foreground" asChild>
                  <Link href={paths.dashboard}>Dashboard</Link>
                </Button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}