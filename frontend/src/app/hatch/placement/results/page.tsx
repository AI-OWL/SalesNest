'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementResults } from '@/features/hatch-placement/components/PlacementResults';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';

export default function PlacementResultsPage() {
  const router = useRouter();
  const { loading, initialized, error, initialize } = useHatchPlacementStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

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

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <HatchPageHeader
        badge="Placement"
        title="Your placement results"
        description="Here is how we mapped your skills — continue into Hatch when you are ready."
        backHref="/hatch/learn"
        backLabel="Back to course"
      />
      <PlacementProgress currentStep="results" />
      <PlacementResults
        onContinue={() => router.push('/hatch/learn')}
      />
    </div>
  );
}
