'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Phone, Target, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface MilestoneCallSectionProps {
  callConfig: Record<string, unknown> | null;
  progress: {
    passed: boolean | null;
    score: number | null;
    attempts: number;
  };
  canRetry: boolean;
  onStart: () => void;
  onComplete: (data: {
    score?: number;
    objectives_met?: Record<string, unknown>;
    duration_seconds?: number;
  }) => void;
}

export function MilestoneCallSection({
  callConfig,
  progress,
  canRetry,
  onStart,
  onComplete,
}: MilestoneCallSectionProps) {
  const [callActive, setCallActive] = useState(false);

  const objectives = Array.isArray(callConfig?.objectives)
    ? (callConfig.objectives as string[])
    : [];

  const hasResult = progress.passed !== null;
  const passed = progress.passed === true;

  function handleStart() {
    setCallActive(true);
    onStart();
  }

  function handleComplete() {
    setCallActive(false);
    onComplete({});
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="w-full rounded-xl border border-border bg-card p-6"
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
          <Phone className="w-5 h-5 text-primary-foreground" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-foreground">Milestone Call</h3>
          <p className="text-sm text-muted-foreground">
            Complete this call to finish the module
          </p>
        </div>
      </div>

      {objectives.length > 0 && (
        <div className="mb-5">
          <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
            <Target className="w-4 h-4 text-muted-foreground" />
            Objectives
          </h4>
          <ul className="space-y-2">
            {objectives.map((objective, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-sm text-muted-foreground"
              >
                <span className="mt-1 w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                {objective}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasResult && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className={cn(
            'mb-5 rounded-lg p-4 border',
            passed
              ? 'bg-success/10 border-success/30'
              : 'bg-destructive/10 border-destructive/30',
          )}
        >
          <div className="flex items-center gap-3">
            <CheckCircle2
              className={cn(
                'w-6 h-6',
                passed ? 'text-success' : 'text-destructive',
              )}
            />
            <div>
              <p className="font-semibold text-foreground">
                {passed ? 'Passed' : 'Not Passed'}
              </p>
              {progress.score !== null && (
                <p className="text-sm text-muted-foreground">
                  Score: {Math.round(progress.score * 100)}%
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                Attempts: {progress.attempts}
              </p>
            </div>
          </div>
        </motion.div>
      )}

      <div className="flex items-center gap-3">
        {!hasResult && !callActive && (
          <Button onClick={handleStart} className="gap-2">
            <Phone className="w-4 h-4" />
            Start Milestone Call
          </Button>
        )}

        {callActive && (
          <Button onClick={handleComplete} variant="outline" className="gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Complete Call
          </Button>
        )}

        {hasResult && !passed && canRetry && (
          <Button onClick={handleStart} variant="outline" className="gap-2">
            <Phone className="w-4 h-4" />
            Retry Call
          </Button>
        )}
      </div>
    </motion.section>
  );
}
