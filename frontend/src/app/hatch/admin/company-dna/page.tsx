'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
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

  const [currentStep, setCurrentStep] = useState(0);
  const [direction, setDirection] = useState(1);

  // Step 1 fields
  const [companyName, setCompanyName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');

  // Step 2 fields
  const [productDescription, setProductDescription] = useState('');
  const [valueProposition, setValueProposition] = useState('');
  const [documentText, setDocumentText] = useState('');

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

  // Pre-fill from existing data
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

  const goBack = () => {
    if (currentStep <= 0) return;
    setDirection(-1);
    setCurrentStep((prev) => prev - 1);
  };

  const runAnalysis = useCallback(async () => {
    setAnalyzing(true);
    setAnalyzeError(null);

    const result = await analyzeCompany({
      company_name: companyName,
      website_url: websiteUrl || undefined,
      product_description: productDescription || undefined,
      value_proposition: valueProposition || undefined,
      document_text: documentText || undefined,
    });

    if (result.error) {
      setAnalyzeError(result.error);
      setAnalyzing(false);
      return;
    }

    if (result.data) {
      setAnalysis(result.data);
      setDirection(1);
      setCurrentStep(2);
    }
    setAnalyzing(false);
  }, [companyName, websiteUrl, productDescription, valueProposition, documentText]);

  const handleAnalyzeAndContinue = () => {
    runAnalysis();
  };

  const handleSkipAnalysis = () => {
    // Set up a blank analysis for manual fill
    setAnalysis({
      industry: '',
      company_description: '',
      icp_description: '',
      prospect_roles: [],
      prospect_company_size_range: '',
      sales_methodology: '',
      common_objections: [],
      core_value_proposition: valueProposition || '',
      website_scraped: false,
      sources_used: [],
    });
    setDirection(1);
    setCurrentStep(2);
  };

  const updateAnalysisField = <K extends keyof AnalyzeCompanyResult>(
    field: K,
    value: AnalyzeCompanyResult[K]
  ) => {
    setAnalysis((prev) => (prev ? { ...prev, [field]: value } : prev));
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

  // Analysis loading overlay
  if (analyzing) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="flex flex-col items-center justify-center py-20">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
            className="mb-6"
          >
            <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary" />
          </motion.div>
          <AnimatePresence mode="wait">
            <motion.p
              key={loadingMsgIndex}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="text-lg font-medium text-foreground"
            >
              {LOADING_MESSAGES[loadingMsgIndex]}
            </motion.p>
          </AnimatePresence>
          <p className="text-sm text-muted-foreground mt-2">
            This usually takes 10-20 seconds
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Progress bar */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-muted-foreground">
            Step {currentStep + 1} of {TOTAL_STEPS}
          </p>
          <button
            onClick={() => router.push('/hatch/admin')}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </div>
      </div>

      {(error || analyzeError) && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive mb-6">
          {error || analyzeError}
        </div>
      )}

      {/* Step content */}
      <div className="relative overflow-hidden min-h-[320px]">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={currentStep}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: 'easeInOut' }}
          >
            <div className="mb-8">
              <h1 className="text-2xl font-bold text-foreground">
                {STEP_TITLES[currentStep].title}
              </h1>
              <p className="text-muted-foreground mt-1">
                {STEP_TITLES[currentStep].subtitle}
              </p>
            </div>

            {currentStep === 0 && (
              <CompanyBasicsStep
                companyName={companyName}
                websiteUrl={websiteUrl}
                onCompanyNameChange={setCompanyName}
                onWebsiteUrlChange={setWebsiteUrl}
              />
            )}

            {currentStep === 1 && (
              <ProductInfoStep
                productDescription={productDescription}
                valueProposition={valueProposition}
                documentText={documentText}
                onProductDescriptionChange={setProductDescription}
                onValuePropositionChange={setValueProposition}
                onDocumentTextChange={setDocumentText}
              />
            )}

            {currentStep === 2 && analysis && (
              <ReviewProfileStep
                analysis={analysis}
                onFieldChange={updateAnalysisField}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-6 border-t border-border mt-8">
        <div>
          {currentStep > 0 && (
            <Button variant="ghost" onClick={goBack}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Step 1: Next */}
          {currentStep === 0 && (
            <Button onClick={goNext} disabled={!canProceedStep1}>
              Next
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          )}

          {/* Step 2: Analyze & Continue + Skip */}
          {currentStep === 1 && (
            <>
              <button
                onClick={handleSkipAnalysis}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Skip analysis
              </button>
              <Button onClick={handleAnalyzeAndContinue}>
                Analyze & Continue
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </>
          )}

          {/* Step 3: Re-analyze + Save */}
          {currentStep === 2 && (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setDirection(-1);
                  setCurrentStep(1);
                }}
                className="text-sm"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Re-analyze
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || !companyName.trim()}
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : null}
                {saving ? 'Saving...' : 'Save & Continue'}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
