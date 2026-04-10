'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementLanding } from '@/features/hatch-placement/components/PlacementLanding';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';

function PlacementPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const enrollmentId = searchParams.get('enrollment');

  const { currentStep, loading, initialized, error, config, attempt, initialize } =
    useHatchPlacementStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  // Redirect based on current step after initialization
  useEffect(() => {
    if (!initialized) return;

    if (currentStep === 'quiz') {
      router.push('/hatch/placement/quiz');
    } else if (currentStep === 'calls') {
      router.push(`/hatch/placement/call/0`);
    } else if (currentStep === 'results') {
      router.push('/hatch/placement/results');
    }
  }, [initialized, currentStep, router]);

  if (loading && !initialized) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" className="mt-4" onClick={initialize}>
          Retry
        </Button>
      </div>
    );
  }

  // Config not found or not enabled — redirect to course
  if (initialized && !config?.enabled) {
    router.push('/hatch/learn');
    return null;
  }

  if (!enrollmentId) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">
          No enrollment specified. Please start from the course page.
        </p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push('/hatch/learn')}
        >
          Go to Course
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <HatchPageHeader
        badge="Placement"
        title="Skills placement"
        description="Short assessment and practice calls so we can tailor your Hatch path."
        backHref="/hatch/learn"
        backLabel="Back to course"
      />
      <PlacementProgress currentStep={currentStep} />
      <PlacementLanding enrollmentId={enrollmentId} />
    </div>
  );
}

export default function PlacementPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>}>
      <PlacementPageContent />
    </Suspense>
  );
}
