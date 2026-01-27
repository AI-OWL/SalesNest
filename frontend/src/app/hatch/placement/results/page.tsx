'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementResults } from '@/features/hatch-placement/components/PlacementResults';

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
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <PlacementProgress currentStep="results" />
      <PlacementResults
        onContinue={() => router.push('/hatch/learn')}
      />
    </div>
  );
}
