'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import { PlacementProgress } from '@/features/hatch-placement/components/PlacementProgress';
import { PlacementCallSetup } from '@/features/hatch-placement/components/PlacementCallSetup';
import { PlacementCallUI } from '@/features/hatch-placement/components/PlacementCallUI';
import type { CallStartResult } from '@/features/hatch-placement/api';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';

export default function PlacementCallPage() {
  const params = useParams();
  const router = useRouter();
  const scenarioIndex = parseInt(params.scenarioIndex as string) || 0;

  const {
    config,
    attempt,
    currentStep,
    loading,
    submitting,
    initialized,
    error,
    initialize,
    startCall,
    completeCall,
    nextScenario,
    completePlacement,
  } = useHatchPlacementStore();

  const [callSession, setCallSession] = useState<CallStartResult | null>(null);
  const [callActive, setCallActive] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    initialize();
  }, [initialize]);

  // Redirect if not in calls step
  useEffect(() => {
    if (!initialized) return;
    if (!attempt) {
      router.push('/hatch/placement');
      return;
    }
    if (currentStep === 'quiz') {
      router.push('/hatch/placement/quiz');
    } else if (currentStep === 'results') {
      router.push('/hatch/placement/results');
    }
  }, [initialized, attempt, currentStep, router]);

  const scenarios = config?.call_scenarios ?? [];
  const scenario = scenarios[scenarioIndex];
  const totalScenarios = scenarios.length;

  const handleStartCall = async () => {
    const result = await startCall(scenarioIndex);
    if (result) {
      setCallSession(result);
      setCallActive(true);
    }
  };

  const handleCallComplete = async (trainingSessionId: string) => {
    setCompleting(true);
    const result = await completeCall(scenarioIndex, trainingSessionId);
    setCallActive(false);
    setCallSession(null);
    setCompleting(false);

    if (result) {
      // Check if all calls are done
      if (result.calls_completed >= result.total_calls) {
        // All calls complete - finalize placement
        await completePlacement();
        router.push('/hatch/placement/results');
      } else {
        // Move to next scenario
        const nextIdx = scenarioIndex + 1;
        router.push(`/hatch/placement/call/${nextIdx}`);
      }
    }
  };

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

  if (!scenario) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Scenario not found.</p>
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
    <div className="mx-auto max-w-4xl space-y-8">
      <HatchPageHeader
        badge="Placement"
        title="Practice call"
        description="Complete each scenario to finish placement — we score and move you forward automatically."
        backHref="/hatch/placement"
        backLabel="Back to placement"
      />
      <PlacementProgress currentStep="calls" />

      {callActive && callSession ? (
        <PlacementCallUI
          trainingSessionId={callSession.training_session_id}
          scenario={callSession.scenario}
          scenarioIndex={scenarioIndex}
          onComplete={handleCallComplete}
        />
      ) : completing ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Scoring your call...</p>
        </div>
      ) : (
        <PlacementCallSetup
          scenario={scenario}
          scenarioIndex={scenarioIndex}
          totalScenarios={totalScenarios}
          loading={submitting}
          onStart={handleStartCall}
        />
      )}
    </div>
  );
}
