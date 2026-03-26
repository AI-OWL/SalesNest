'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementQuiz } from '@/features/hatch-placement/components/PlacementQuiz';

export default function PlacementQuizPage() {
  const router = useRouter();
  const { config, attempt, currentStep, loading, initialized, error, initialize } =
    useHatchPlacementStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  // Redirect if not in quiz step
  useEffect(() => {
    if (!initialized) return;

    if (!attempt) {
      router.push('/hatch/placement');
      return;
    }
    if (currentStep === 'calls') {
      router.push('/hatch/placement/call/0');
    } else if (currentStep === 'results') {
      router.push('/hatch/placement/results');
    }
  }, [initialized, attempt, currentStep, router]);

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

  const questions = config?.quiz_questions ?? [];

  if (questions.length === 0) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">No quiz questions available.</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push('/hatch/placement')}
        >
          Go Back
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <PlacementProgress currentStep="quiz" />
      <PlacementQuiz questions={questions} />
    </div>
  );
}
