'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementResults } from '@/features/hatch-placement/components/PlacementResults';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchPlacementBootstrapSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

export default function PlacementResultsPage() {
  const router = useRouter();
  const { loading, initialized, error, initialize } = useHatchPlacementStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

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

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <HatchPageHeader
        badge="Placement"
        title="Your placement results"
        description="Here is how we mapped your skills , continue into Hatch when you are ready."
        backHref="/home#rep-course-map"
        backLabel="Back to course"
      />
      <PlacementProgress currentStep="results" />
      <PlacementResults
        onContinue={() => router.push('/home#rep-course-map')}
      />
    </div>
  );
}
