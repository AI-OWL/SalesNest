'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementLanding } from '@/features/hatch-placement/components/PlacementLanding';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchPlacementBootstrapSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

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
    return <HatchPlacementBootstrapSkeleton />;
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
    router.push('/home#rep-course-map');
    return null;
  }

  if (!enrollmentId) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">
          No enrollment specified. Please start from your learning home.
        </p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push('/home#rep-course-map')}
        >
          Go to learning home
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
        backHref="/home#rep-course-map"
        backLabel="Back to course"
      />
      <PlacementProgress currentStep={currentStep} />
      <PlacementLanding enrollmentId={enrollmentId} />
    </div>
  );
}

export default function PlacementPage() {
  return (
    <Suspense fallback={<HatchPlacementBootstrapSkeleton />}>
      <PlacementPageContent />
    </Suspense>
  );
}
