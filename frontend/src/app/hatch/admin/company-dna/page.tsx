'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Building2,
  FileText,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { InsightsDisplay } from '@/features/hatch-admin/components/InsightsDisplay';
import type { CompanyDnaInput } from '@/features/hatch-admin/api';
import { postHatchEnrichCompany, postHatchImproveText } from '@/features/hatch-admin/api';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';
import { HatchDnaStepProgress } from '@/features/hatch-admin/components/HatchDnaStepProgress';
import { DnaFieldLabel } from '@/features/hatch-admin/components/DnaFieldLabel';
import { CompanyDocInput } from '@/features/hatch-admin/components/CompanyDocInput';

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

const METHODOLOGIES = [
  'MEDDIC',
  'Challenger Sale',
  'SPIN Selling',
  'Sandler',
  'Solution Selling',
  'Custom',
];

const STEPS = [
  { key: 'basics', label: 'Basics', icon: Building2, color: '#3B82F6' },
  { key: 'about', label: 'About', icon: FileText, color: '#E53935' },
  { key: 'target', label: 'Target', icon: Target, color: '#F59E0B' },
  { key: 'sales', label: 'Sales & AI', icon: TrendingUp, color: '#22C55E' },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

export default function CompanyDnaPage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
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
  const [enrichingSite, setEnrichingSite] = useState(false);
  const [improvingField, setImprovingField] = useState<'desc' | 'onepager' | null>(null);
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
        sales_methodology: companyDna.sales_methodology || '',
      });
    }
  }, [companyDna]);

  const updateField = (field: keyof CompanyDnaInput, value: string | string[]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const canProceedBasics =
    form.company_name.trim().length > 0 && (form.industry || '').trim().length > 0;
  const canProceedAbout = (form.company_description || '').trim().length > 0;
  const canProceedTarget =
    (form.icp_description || '').trim().length > 0 && (form.prospect_roles || []).length > 0;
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

  const handleSave = async () => {
    clearError();
    if (!form.company_name.trim()) return false;
    return saveCompanyDna(form);
  };

  const handleNext = async () => {
    if (!stepCanProceed(step)) return;
    clearError();
    const success = await handleSave();
    if (!success && step === 'basics') return;
    if (stepIndex < STEPS.length - 1) setStep(STEPS[stepIndex + 1].key);
  };

  const handleBack = () => {
    if (stepIndex > 0) setStep(STEPS[stepIndex - 1].key);
  };

  const handleSaveAndContinue = async () => {
    clearError();
    const success = await handleSave();
    if (success) router.push(paths.messaging);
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
          company_one_pager:
            (prev.company_one_pager || '').trim().length > 0
              ? prev.company_one_pager
              : res.data?.value_props || prev.company_one_pager,
        }));
        setStep('about');
      }
    } finally {
      setEnrichingSite(false);
    }
  };

  const handleGenerateInsights = async () => {
    clearError();
    await generateInsights();
  };

  if (loading && !companyDna) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl overflow-visible">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Company DNA</h1>
        <p className="text-muted-foreground mt-1">
          Define your company identity, ICP, and sales approach. You can save
          and resume anytime.
        </p>
      </div>

      <HatchDnaStepProgress
        steps={STEPS.map(({ key, label }) => ({ id: key, label }))}
        currentId={step}
        completedIds={completedStepIds}
        onStepSelect={(id) => setStep(id as StepKey)}
      />

      <div
        className="flex flex-wrap gap-1.5 pb-4 border-b border-border overflow-visible"
        role="tablist"
        aria-label="Section"
      >
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = s.key === step;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(s.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium border transition-colors',
                active
                  ? 'bg-card border-border text-foreground shadow-sm'
                  : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" style={{ color: s.color }} />
              {s.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Step 1: Basics */}
      {step === 'basics' && (
        <section className="space-y-4 overflow-visible">
          <h2 className="text-lg font-semibold text-foreground">
            Company basics
          </h2>
          <div className="space-y-2">
            <DnaFieldLabel htmlFor="company_name" required>
              Company name
            </DnaFieldLabel>
            <Input
              id="company_name"
              value={form.company_name}
              onChange={(e) => updateField('company_name', e.target.value)}
              placeholder="Your company name"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <DnaFieldLabel htmlFor="industry" required>
                Industry
              </DnaFieldLabel>
              <Input
                id="industry"
                list="hatch-industry-suggestions"
                value={form.industry || ''}
                onChange={(e) => updateField('industry', e.target.value)}
                placeholder="e.g., SaaS, Healthcare"
              />
              <datalist id="hatch-industry-suggestions">
                {INDUSTRIES.map((ind) => (
                  <option key={ind} value={ind} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <DnaFieldLabel htmlFor="company_size">Company size</DnaFieldLabel>
              <select
                id="company_size"
                value={form.company_size || ''}
                onChange={(e) => updateField('company_size', e.target.value)}
                className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Select size</option>
                {COMPANY_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s} employees
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <DnaFieldLabel htmlFor="company_website">Website URL</DnaFieldLabel>
            <Input
              id="company_website"
              value={form.company_website || ''}
              onChange={(e) => updateField('company_website', e.target.value)}
              onBlur={() => runWebsiteEnrich()}
              placeholder="https://yourcompany.com"
            />
            {enrichingSite && (
              <p className="text-xs text-muted-foreground animate-pulse">
                Fetching company intel from the web…
              </p>
            )}
          </div>
        </section>
      )}

      {/* Step 2: About */}
      {step === 'about' && (
        <section className="space-y-4 overflow-visible">
          <h2 className="text-lg font-semibold text-foreground">
            About your company
          </h2>

          <div className="space-y-2">
            <DnaFieldLabel>Upload company doc</DnaFieldLabel>
            <CompanyDocInput
              disabled={saving}
              onExtractedText={(text) => {
                setForm((prev) => ({
                  ...prev,
                  company_one_pager: text,
                  company_description:
                    (prev.company_description || '').trim().length > 0
                      ? prev.company_description
                      : text.slice(0, 2000),
                }));
              }}
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DnaFieldLabel htmlFor="company_description" required>
                What does your company do?
              </DnaFieldLabel>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1"
                disabled={improvingField !== null}
                onClick={async () => {
                  const t = (form.company_description || '').trim();
                  if (!t) return;
                  setImprovingField('desc');
                  const res = await postHatchImproveText({
                    text: t,
                    context: 'Company DNA — what the company does',
                  });
                  setImprovingField(null);
                  if (res.data?.improved) updateField('company_description', res.data.improved);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {improvingField === 'desc' ? '…' : 'Improve with AI'}
              </Button>
            </div>
            <textarea
              id="company_description"
              value={form.company_description || ''}
              onChange={(e) =>
                updateField('company_description', e.target.value)
              }
              placeholder="Briefly describe what your company does..."
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y overflow-visible"
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DnaFieldLabel htmlFor="company_one_pager">What makes you different?</DnaFieldLabel>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1"
                disabled={improvingField !== null}
                onClick={async () => {
                  const t = (form.company_one_pager || '').trim();
                  if (!t) return;
                  setImprovingField('onepager');
                  const res = await postHatchImproveText({
                    text: t,
                    context: 'Core value proposition / differentiation',
                  });
                  setImprovingField(null);
                  if (res.data?.improved) updateField('company_one_pager', res.data.improved);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {improvingField === 'onepager' ? '…' : 'Improve with AI'}
              </Button>
            </div>
            <textarea
              id="company_one_pager"
              value={form.company_one_pager || ''}
              onChange={(e) =>
                updateField('company_one_pager', e.target.value)
              }
              placeholder="Core value proposition — what makes you the obvious choice?"
              rows={4}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y overflow-visible"
            />
          </div>
        </section>
      )}

      {/* Step 3: Target */}
      {step === 'target' && (
        <section className="space-y-4 overflow-visible">
          <h2 className="text-lg font-semibold text-foreground">
            Target buyer
          </h2>
          <div className="space-y-2">
            <DnaFieldLabel required>Target industries / prospect roles</DnaFieldLabel>
            <DynamicListInput
              items={form.prospect_roles || []}
              onChange={(roles) => updateField('prospect_roles', roles)}
              placeholder="Add a role or industry focus (e.g., CTO, VP Sales)..."
              maxItems={10}
            />
          </div>
          <div className="space-y-2">
            <DnaFieldLabel htmlFor="icp_description" required>
              Ideal customer profile (ICP)
            </DnaFieldLabel>
            <textarea
              id="icp_description"
              value={form.icp_description || ''}
              onChange={(e) => updateField('icp_description', e.target.value)}
              placeholder="Describe your ideal customer profile..."
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y overflow-visible"
            />
          </div>
          <div className="space-y-2">
            <DnaFieldLabel htmlFor="prospect_company_size_range">
              Target company size
            </DnaFieldLabel>
            <select
              id="prospect_company_size_range"
              value={form.prospect_company_size_range || ''}
              onChange={(e) =>
                updateField('prospect_company_size_range', e.target.value)
              }
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select target size</option>
              {PROSPECT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} employees
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {/* Step 4: Sales & AI */}
      {step === 'sales' && (
        <section className="space-y-6 overflow-visible">
          <h2 className="text-lg font-semibold text-foreground">
            Sales approach
          </h2>
          <div className="space-y-2">
            <DnaFieldLabel htmlFor="sales_methodology" required>
              Sales approach / methodology
            </DnaFieldLabel>
            <select
              id="sales_methodology"
              value={form.sales_methodology || ''}
              onChange={(e) =>
                updateField('sales_methodology', e.target.value)
              }
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select methodology</option>
              {METHODOLOGIES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            Add product messaging, training materials, and hire challenges in{' '}
            <Link href={paths.messaging} className="text-primary underline-offset-2 hover:underline">
              Product context
            </Link>{' '}
            after saving Company DNA.
          </p>

          <div className="pt-4 border-t border-border">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-foreground">
                AI Insights
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerateInsights}
                disabled={generatingInsights || !companyDna}
              >
                {generatingInsights ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 mr-2" />
                )}
                {generatingInsights ? 'Generating...' : 'Generate'}
              </Button>
            </div>
            {!companyDna && (
              <p className="text-sm text-muted-foreground">
                Save your Company DNA first, then generate AI insights.
              </p>
            )}
            <InsightsDisplay
              objections={companyDna?.ai_generated_objections || null}
              insights={companyDna?.ai_insights || null}
            />
          </div>
        </section>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
        <div className="flex gap-2">
          {stepIndex > 0 ? (
            <Button variant="outline" onClick={handleBack}>
              <ChevronLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          ) : null}
          {stepIndex < STEPS.length - 1 ? (
            <Button onClick={handleNext} disabled={saving || !stepCanProceed(step)}>
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              {saving ? 'Saving...' : 'Save & Next'}
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button
              onClick={handleSaveAndContinue}
              disabled={saving || !canProceedSales}
            >
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              {saving ? 'Saving...' : 'Save & Continue'}
            </Button>
          )}
        </div>
        <Button variant="ghost" asChild>
          <Link href={paths.dashboard}>Back to Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
