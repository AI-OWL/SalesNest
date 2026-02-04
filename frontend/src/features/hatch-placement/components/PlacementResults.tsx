'use client';

import { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  SkipForward,
  Trophy,
} from 'lucide-react';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';

interface PlacementResultsProps {
  onContinue: () => void;
  className?: string;
}

export function PlacementResults({
  onContinue,
  className,
}: PlacementResultsProps) {
  const { results, placementResult, loading, error, fetchResults } =
    useHatchPlacementStore();

  useEffect(() => {
    if (!results) {
      fetchResults();
    }
  }, [results, fetchResults]);

  if (loading && !results) {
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
        <Button variant="outline" className="mt-4" onClick={fetchResults}>
          Retry
        </Button>
      </div>
    );
  }

  const modules = results?.modules ?? [];
  const attempt = results?.attempt;
  const skippedCount =
    placementResult?.skipped_module_count ??
    modules.filter((m) => m.skipped).length;
  const totalModules =
    placementResult?.total_modules ?? modules.length;
  const threshold =
    placementResult?.placement_threshold ??
    (modules[0]?.threshold ?? 0.8);

  return (
    <div className={cn('max-w-2xl mx-auto space-y-8', className)}>
      {/* Summary header */}
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
          <Trophy className="w-8 h-8 text-primary" />
        </div>
        <h2 className="text-2xl font-bold text-foreground">
          Placement Complete
        </h2>
        <p className="text-muted-foreground">
          {skippedCount > 0
            ? `You placed out of ${skippedCount} of ${totalModules} modules!`
            : 'Assessment complete. All modules are required based on your scores.'}
        </p>
      </div>

      {/* Score summary */}
      {attempt && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-2xl font-bold text-foreground">
              {attempt.quiz_score !== null
                ? `${Math.round(attempt.quiz_score * 100)}%`
                : '-'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Quiz Score</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-2xl font-bold text-foreground">
              {attempt.calls_completed}/3
            </p>
            <p className="text-xs text-muted-foreground mt-1">Calls Done</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 text-center col-span-2 md:col-span-1">
            <p className="text-2xl font-bold text-primary">
              {skippedCount}/{totalModules}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Modules Skipped
            </p>
          </div>
        </div>
      )}

      {/* Module results */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold text-foreground">
          Module Results
        </h3>
        <div className="space-y-2">
          {modules.map((module) => {
            const scorePercent =
              module.score !== null ? Math.round(module.score * 100) : null;
            const meetsThreshold =
              module.score !== null && module.score >= threshold;

            return (
              <div
                key={module.module_id}
                className={cn(
                  'flex items-center gap-3 p-4 rounded-lg border transition-colors',
                  module.skipped
                    ? 'border-success/30 bg-success/5'
                    : 'border-border bg-card'
                )}
              >
                {/* Status icon */}
                <div className="flex-shrink-0">
                  {module.skipped ? (
                    <SkipForward className="w-5 h-5 text-success" />
                  ) : module.never_skippable ? (
                    <Lock className="w-5 h-5 text-muted-foreground" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-muted-foreground" />
                  )}
                </div>

                {/* Module info */}
                <div className="flex-1 min-w-0">
                  <p
                    className={cn(
                      'font-medium text-sm truncate',
                      module.skipped
                        ? 'text-success'
                        : 'text-foreground'
                    )}
                  >
                    {module.title}
                  </p>
                </div>

                {/* Score */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {scorePercent !== null && (
                    <span
                      className={cn(
                        'text-sm font-medium',
                        meetsThreshold
                          ? 'text-success'
                          : 'text-muted-foreground'
                      )}
                    >
                      {scorePercent}%
                    </span>
                  )}

                  {/* Score bar */}
                  <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        meetsThreshold ? 'bg-success' : 'bg-muted-foreground/50'
                      )}
                      style={{
                        width: `${scorePercent ?? 0}%`,
                      }}
                    />
                  </div>

                  {/* Badges */}
                  {module.skipped && (
                    <Badge variant="success" size="sm">
                      Placed Out
                    </Badge>
                  )}
                  {module.never_skippable && !module.skipped && (
                    <Badge variant="outline" size="sm">
                      Required
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Threshold indicator */}
        <p className="text-xs text-muted-foreground text-center">
          Passing threshold: {Math.round(threshold * 100)}%
        </p>
      </div>

      {/* Continue button */}
      <div className="flex justify-center pt-4">
        <Button size="lg" onClick={onContinue}>
          Continue to Course
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
