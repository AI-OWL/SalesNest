'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Sparkles, ChevronRight, ChevronLeft, Building2, FileText, Target, TrendingUp, Upload, FileUp } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { InsightsDisplay } from '@/features/hatch-admin/components/InsightsDisplay';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';
import type { CompanyDnaInput } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';
import {
  analyzeCompany,
  type AnalyzeCompanyResult,
} from '@/features/hatch-admin/api/companyAnalyzer';
import { CompanyBasicsStep } from './components/CompanyBasicsStep';
import { ProductInfoStep } from './components/ProductInfoStep';
import { ReviewProfileStep } from './components/ReviewProfileStep';

const TOTAL_STEPS = 3;

const STEP_TITLES = [
  { title: "What's your company called?", subtitle: 'This is the foundation of your Company DNA.' },
  { title: 'What do you sell?', subtitle: 'Describe your product and value proposition.' },
  { title: 'Review your profile', subtitle: 'AI has built your company profile. Review and edit before saving.' },
];

const LOADING_MESSAGES = [
  'Analyzing your company...',
  'Scraping website content...',
  'Identifying your industry...',
  'Building customer profile...',
  'Generating sales insights...',
  'Almost done...',
];

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -300 : 300,
    opacity: 0,
  }),
};

const STEPS = [
  { key: 'basics', label: 'Basics', icon: Building2 },
  { key: 'about', label: 'About', icon: FileText },
  { key: 'target', label: 'Target', icon: Target },
  { key: 'sales', label: 'Sales & AI', icon: TrendingUp },
] as const;
type StepKey = (typeof STEPS)[number]['key'];

export default function CompanyDnaPage() {
  const router = useRouter();
  const {
    companyDna,
    hatchConfig,
    loading,
    saving,
    error,
    fetchCompanyDna,
    fetchHatchConfig,
    saveCompanyDna,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [step, setStep] = useState<StepKey>('basics');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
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

  // Step 3: AI analysis result (editable)
  const [analysis, setAnalysis] = useState<AnalyzeCompanyResult | null>(null);

  // Loading state for AI analysis
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [loadingMsgIndex, setLoadingMsgIndex] = useState(0);

  // Fetch existing data on mount
  useEffect(() => {
    fetchCompanyDna();
    fetchHatchConfig();
  }, [fetchCompanyDna, fetchHatchConfig]);

  useEffect(() => {
    if (companyDna) {
      setCompanyName(companyDna.company_name || '');
      setWebsiteUrl(companyDna.company_website || '');
    }
  }, [companyDna]);

  useEffect(() => {
    if (hatchConfig) {
      setProductDescription(hatchConfig.product_description || '');
      setValueProposition(hatchConfig.core_value_proposition || '');
    }
  }, [hatchConfig]);

  // Rotate loading messages during analysis
  useEffect(() => {
    if (!analyzing) return;
    setLoadingMsgIndex(0);
    const interval = setInterval(() => {
      setLoadingMsgIndex((prev) =>
        prev < LOADING_MESSAGES.length - 1 ? prev + 1 : prev
      );
    }, 2500);
    return () => clearInterval(interval);
  }, [analyzing]);

  const progressPercent = ((currentStep + 1) / TOTAL_STEPS) * 100;

  const canProceedStep1 = companyName.trim().length > 0;

  const goNext = () => {
    if (currentStep >= TOTAL_STEPS - 1) return;
    setDirection(1);
    setCurrentStep((prev) => prev + 1);
  };

  const stepIndex = STEPS.findIndex((s) => s.key === step);
  const canProceedStep1 = form.company_name.trim().length > 0;

  const handleSave = async () => {
    clearError();
    if (!form.company_name.trim()) return false;
    return saveCompanyDna(form);
  };

  const handleNext = async () => {
    if (step === 'basics' && !canProceedStep1) return;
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
    if (success) router.push('/hatch/admin/sales-outcomes');
  };

  const handleSave = async () => {
    if (!analysis || !companyName.trim()) return;
    clearError();

    // Save Company DNA and Hatch Config in parallel
    const [dnaSuccess, configSuccess] = await Promise.all([
      saveCompanyDna({
        company_name: companyName,
        company_website: websiteUrl || undefined,
        industry: analysis.industry || undefined,
        company_description: analysis.company_description || undefined,
        icp_description: analysis.icp_description || undefined,
        prospect_roles: analysis.prospect_roles.length > 0 ? analysis.prospect_roles : undefined,
        prospect_company_size_range: analysis.prospect_company_size_range || undefined,
        sales_methodology: analysis.sales_methodology || undefined,
      }),
      saveHatchConfig({
        product_description: productDescription || analysis.company_description || undefined,
        core_value_proposition: analysis.core_value_proposition || undefined,
        common_objections: analysis.common_objections.length > 0 ? analysis.common_objections : undefined,
      }),
    ]);

    if (dnaSuccess && configSuccess) {
      router.push('/hatch/admin/product-context');
    }
  };

  if (loading && !companyDna) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Company DNA</h1>
        <p className="text-muted-foreground mt-1">
          Define your company identity, ICP, and sales approach. You can save and resume anytime.
        </p>
      </div>
    );
  }

      {/* Stepper */}
      <nav aria-label="Progress" className="flex items-center gap-1">
        {STEPS.map((s, i) => {
          const isActive = s.key === step;
          const isPast = stepIndex > i;
          const Icon = s.icon;
          return (
            <div key={s.key} className="flex items-center">
              <button
                type="button"
                onClick={() => setStep(s.key)}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive && 'bg-primary/15 text-primary ring-1 ring-primary/30',
                  isPast && !isActive && 'text-muted-foreground hover:text-foreground',
                  !isActive && !isPast && 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="hidden sm:inline">{s.label}</span>
              </button>
              {i < STEPS.length - 1 && (
                <ChevronRight className="w-4 h-4 text-muted-foreground/60 flex-shrink-0 mx-0.5" />
              )}
            </div>
          );
        })}
      </nav>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Step 1: Basics */}
      {step === 'basics' && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">Company basics</h2>
          <div className="space-y-2">
            <Label htmlFor="company_name">Company Name *</Label>
            <Input
              id="company_name"
              value={form.company_name}
              onChange={(e) => updateField('company_name', e.target.value)}
              placeholder="Your company name"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Input
                id="industry"
                value={form.industry || ''}
                onChange={(e) => updateField('industry', e.target.value)}
                placeholder="e.g., SaaS, Healthcare"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company_size">Company Size</Label>
              <select
                id="company_size"
                value={form.company_size || ''}
                onChange={(e) => updateField('company_size', e.target.value)}
                className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Select size</option>
                {COMPANY_SIZES.map((s) => (
                  <option key={s} value={s}>{s} employees</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="company_website">Website</Label>
            <Input
              id="company_website"
              value={form.company_website || ''}
              onChange={(e) => updateField('company_website', e.target.value)}
              placeholder="https://yourcompany.com"
            />
          </div>
        </section>
      )}

      {/* Step 2: About */}
      {step === 'about' && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">About your company</h2>

          {/* Document upload: digest and use for context */}
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <FileUp className="w-4 h-4" />
              Upload company doc
            </div>
            <p className="text-xs text-muted-foreground">
              Upload a PDF or DOCX (e.g. one-pager, pitch deck). We’ll extract text you can use below.
            </p>
            {uploadError && (
              <p className="text-sm text-destructive">{uploadError}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer">
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  disabled={uploadingDoc}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadingDoc(true);
                    setExtractedText(null);
                    setUploadError(null);
                    const { data, error } = await uploadCompanyDocument(f);
                    setUploadingDoc(false);
                    e.target.value = '';
                    if (error) {
                      setUploadError(error);
                      return;
                    }
                    if (data?.extracted_text) setExtractedText(data.extracted_text);
                  }}
                />
                <span
                  className={cn(
                    'inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium transition-colors',
                    uploadingDoc ? 'opacity-50 cursor-not-allowed' : 'hover:bg-muted/50'
                  )}
                >
                  {uploadingDoc ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  {uploadingDoc ? 'Extracting...' : 'Choose PDF or DOCX'}
                </span>
              </label>
              {extractedText && (
                <>
                  <span className="text-xs text-muted-foreground">
                    {extractedText.length} chars extracted
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      updateField('company_description', extractedText.slice(0, 2000));
                      setExtractedText(null);
                    }}
                  >
                    Use for description
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      updateField('company_one_pager', extractedText);
                      setExtractedText(null);
                    }}
                  >
                    Use for one-pager
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="company_description">Company Description</Label>
            <textarea
              id="company_description"
              value={form.company_description || ''}
              onChange={(e) => updateField('company_description', e.target.value)}
              placeholder="Briefly describe what your company does..."
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company_one_pager">Company One-Pager</Label>
            <textarea
              id="company_one_pager"
              value={form.company_one_pager || ''}
              onChange={(e) => updateField('company_one_pager', e.target.value)}
              placeholder="Paste your company's one-pager or elevator pitch..."
              rows={4}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </section>
      )}

      {/* Step 3: Target */}
      {step === 'target' && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">Target buyer</h2>
          <div className="space-y-2">
            <Label>Prospect Roles</Label>
            <DynamicListInput
              items={form.prospect_roles || []}
              onChange={(roles) => updateField('prospect_roles', roles)}
              placeholder="Add a role (e.g., CTO, VP Sales)..."
              maxItems={10}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="icp_description">ICP Description</Label>
            <textarea
              id="icp_description"
              value={form.icp_description || ''}
              onChange={(e) => updateField('icp_description', e.target.value)}
              placeholder="Describe your ideal customer profile..."
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="prospect_company_size_range">Target Company Size</Label>
            <select
              id="prospect_company_size_range"
              value={form.prospect_company_size_range || ''}
              onChange={(e) => updateField('prospect_company_size_range', e.target.value)}
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select target size</option>
              {PROSPECT_SIZES.map((s) => (
                <option key={s} value={s}>{s} employees</option>
              ))}
            </select>
          </div>
        </section>
      )}

      {/* Step 4: Sales & AI */}
      {step === 'sales' && (
        <section className="space-y-6">
          <h2 className="text-lg font-semibold text-foreground">Sales approach</h2>
          <div className="space-y-2">
            <Label htmlFor="sales_methodology">Sales Methodology</Label>
            <select
              id="sales_methodology"
              value={form.sales_methodology || ''}
              onChange={(e) => updateField('sales_methodology', e.target.value)}
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select methodology</option>
              {METHODOLOGIES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="pt-4 border-t border-border">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-foreground">AI Insights</h3>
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
            <Button
              onClick={handleNext}
              disabled={saving || (step === 'basics' && !canProceedStep1)}
            >
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {saving ? 'Saving...' : 'Save & Next'}
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button
              onClick={handleSaveAndContinue}
              disabled={saving || !form.company_name.trim()}
            >
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {saving ? 'Saving...' : 'Save & Continue'}
            </Button>
          )}
        </div>
        <Button variant="ghost" asChild>
          <Link href="/hatch/admin">Back to Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
