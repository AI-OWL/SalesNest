'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore, type CourseScaffolding } from '@/store/hatchCourseStore';
import { CourseWizard } from '@/features/hatch-course/components/CourseWizard';
import { CourseScaffoldingPreview } from '@/features/hatch-course/components/CourseScaffoldingPreview';

export default function CreateCoursePage() {
  const router = useRouter();
  const {
    wizardCourseId,
    scaffolding,
    wizardLoading,
    saving,
    error,
    startWizard,
    approveScaffolding,
    forceGenerateScaffolding,
    clearError,
  } = useHatchCourseStore();

  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!started) {
      setStarted(true);
      startWizard();
    }
  }, [started, startWizard]);

  const handleApprove = async (overrides?: { title?: string; description?: string }) => {
    const success = await approveScaffolding(overrides);
    if (success) {
      router.push('/hatch/admin/course');
    }
  };

  const handleRegenerate = async () => {
    await forceGenerateScaffolding();
  };

  const handleScaffoldingGenerated = (_scaffolding: CourseScaffolding) => {
    // Scaffolding is already set in store by the wizard
  };

  // Initial loading state
  if (!wizardCourseId && wizardLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Setting up the course wizard...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/hatch/admin/course')}
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        <h1 className="text-2xl font-bold">
          {scaffolding ? 'Review Course Structure' : 'Create Course'}
        </h1>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4 flex items-center justify-between">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="ghost" size="sm" onClick={clearError}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Wizard or Scaffolding Preview */}
      {scaffolding ? (
        <CourseScaffoldingPreview
          scaffolding={scaffolding}
          onApprove={handleApprove}
          onRegenerate={handleRegenerate}
          loading={saving || wizardLoading}
        />
      ) : wizardCourseId ? (
        <CourseWizard
          courseId={wizardCourseId}
          onScaffoldingGenerated={handleScaffoldingGenerated}
        />
      ) : (
        <div className="text-center py-10 text-muted-foreground">
          <p>Failed to start the wizard. Please try again.</p>
          <Button className="mt-4" onClick={() => startWizard()}>
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}
