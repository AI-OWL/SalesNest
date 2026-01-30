'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, BookOpen, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';

export default function CurriculumPage() {
  const router = useRouter();
  const {
    hatchConfig,
    checklist,
    loading,
    generatingCurriculum,
    error,
    fetchHatchConfig,
    fetchChecklist,
    generateCurriculum,
    clearError,
  } = useHatchAdminStore();

  useEffect(() => {
    fetchHatchConfig();
    fetchChecklist();
  }, [fetchHatchConfig, fetchChecklist]);

  const isGenerated = hatchConfig?.curriculum_generated ?? false;

  // Check prerequisites
  const prerequisites = [
    {
      key: 'company_dna',
      label: 'Company DNA',
      done: checklist?.items.find((i) => i.key === 'company_dna')?.completed ?? false,
    },
    {
      key: 'sales_outcomes',
      label: 'Sales Outcomes',
      done: checklist?.items.find((i) => i.key === 'sales_outcomes')?.completed ?? false,
    },
    {
      key: 'product_context',
      label: 'Product Context',
      done: checklist?.items.find((i) => i.key === 'product_context')?.completed ?? false,
    },
  ];
  const allPrerequisitesMet = prerequisites.every((p) => p.done);

  const handleGenerate = async () => {
    clearError();
    const success = await generateCurriculum();
    if (success) {
      fetchHatchConfig();
    }
  };

  if (loading && !hatchConfig) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Training Curriculum
        </h1>
        <p className="text-muted-foreground mt-1">
          Generate a training curriculum based on your Company DNA and configuration.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Prerequisites */}
      {!isGenerated && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            Prerequisites
          </h2>
          <div className="space-y-2">
            {prerequisites.map((p) => (
              <div key={p.key} className="flex items-center gap-3">
                {p.done ? (
                  <CheckCircle2 className="w-5 h-5 text-success" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-muted-foreground" />
                )}
                <span
                  className={
                    p.done ? 'text-foreground' : 'text-muted-foreground'
                  }
                >
                  {p.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generate / Status */}
      <div className="p-6 rounded-xl bg-card border border-border">
        {isGenerated ? (
          <div className="text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
            <h2 className="text-lg font-semibold text-foreground">
              Curriculum Generated
            </h2>
            <p className="text-sm text-muted-foreground">
              Your training curriculum has been created. The full curriculum
              editor will be available in a future update.
            </p>
            <Button variant="outline" disabled>
              <BookOpen className="w-4 h-4 mr-2" />
              Edit Curriculum (Coming Soon)
            </Button>
          </div>
        ) : (
          <div className="text-center space-y-3">
            <BookOpen className="w-12 h-12 text-muted-foreground mx-auto" />
            <h2 className="text-lg font-semibold text-foreground">
              Ready to Generate
            </h2>
            <p className="text-sm text-muted-foreground">
              {allPrerequisitesMet
                ? 'All prerequisites are met. Generate your training curriculum.'
                : 'Complete the prerequisite steps above before generating.'}
            </p>
            <Button
              onClick={handleGenerate}
              disabled={!allPrerequisitesMet || generatingCurriculum}
            >
              {generatingCurriculum ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              {generatingCurriculum
                ? 'Generating...'
                : 'Generate Curriculum'}
            </Button>
          </div>
        )}
      </div>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button
          onClick={() => router.push('/hatch/admin/completion-rules')}
        >
          Continue
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push('/hatch/admin/product-context')}
        >
          Back
        </Button>
      </div>
    </div>
  );
}
