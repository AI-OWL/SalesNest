'use client';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ClipboardCheck, FastForward, Loader2 } from 'lucide-react';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';

interface PlacementLandingProps {
  enrollmentId: string;
  className?: string;
}

export function PlacementLanding({
  enrollmentId,
  className,
}: PlacementLandingProps) {
  const { config, submitting, error, startPlacement, clearError } =
    useHatchPlacementStore();

  const handleStartPlacement = async () => {
    clearError();
    await startPlacement(enrollmentId);
  };

  const quizCount = config?.quiz_questions?.length ?? 0;
  const callCount = config?.call_scenarios?.length ?? 3;

  return (
    <div className={cn('max-w-2xl mx-auto space-y-8', className)}>
      <div className="text-center space-y-3">
        <h1 className="text-3xl font-bold text-foreground">
          Placement Assessment
        </h1>
        <p className="text-muted-foreground text-lg">
          Already have sales experience? Take a quick assessment to skip modules
          you&apos;ve already mastered.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive text-center">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Take Assessment */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4 hover:shadow-elevated transition-shadow">
          <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
            <ClipboardCheck className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            Take Placement Assessment
          </h2>
          <p className="text-sm text-muted-foreground">
            Complete a {quizCount}-question quiz and {callCount} Hatch voice calls.
            Modules where you score above{' '}
            {Math.round((config?.placement_threshold ?? 0.8) * 100)}% will be
            skipped.
          </p>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              {quizCount} knowledge questions
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              {callCount} simulated sales calls
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              Personalized module placement
            </li>
          </ul>
          <Button
            className="w-full"
            onClick={handleStartPlacement}
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : null}
            {submitting ? 'Starting...' : 'Start Assessment'}
          </Button>
        </div>

        {/* Skip to Beginning */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4 hover:shadow-elevated transition-shadow">
          <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
            <FastForward className="w-6 h-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">
            Start from the Beginning
          </h2>
          <p className="text-sm text-muted-foreground">
            Skip the assessment and complete all modules in order. Recommended
            if you&apos;re new to sales or want a thorough refresher.
          </p>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
              Complete all modules
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
              Full learning experience
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
              No assessment required
            </li>
          </ul>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              // Navigate directly to course without placement
              window.location.href = '/home#rep-course-map';
            }}
          >
            Start from Beginning
          </Button>
        </div>
      </div>
    </div>
  );
}
