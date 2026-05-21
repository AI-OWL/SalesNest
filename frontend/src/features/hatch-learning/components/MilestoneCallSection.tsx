'use client';

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Phone, Target, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { CallStartResult } from '@/features/hatch-learning/api';
import { CallModal } from './CallModal';

interface MilestoneCallSectionProps {
  callConfig: Record<string, unknown> | null;
  progress: {
    passed: boolean | null;
    score: number | null;
    attempts: number;
  };
  canRetry: boolean;
  onStart: () => Promise<CallStartResult | null>;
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
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [callSession, setCallSession] = useState<CallStartResult | null>(null);

  const objectives = Array.isArray(callConfig?.objectives)
    ? (callConfig.objectives as string[])
    : [];

  const hasResult = progress.passed !== null;
  const passed = progress.passed === true;

  const handleStart = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await onStart();
      if (result && result.training_session_id && result.ws_url) {
        setCallSession(result);
        setIsModalOpen(true);
      }
    } finally {
      setIsLoading(false);
    }
  }, [onStart]);

  const handleCallComplete = useCallback(
    (result: { score: number; passed: boolean }) => {
      setIsModalOpen(false);
      setCallSession(null);
      onComplete({
        score: result.score,
      });
    },
    [onComplete]
  );

  const handleModalClose = useCallback(() => {
    setIsModalOpen(false);
    setCallSession(null);
  }, []);

  return (
    <>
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
                    Score: {Math.round(progress.score)}%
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
          {!hasResult && (
            <Button onClick={handleStart} disabled={isLoading} className="gap-2">
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              {isLoading ? 'Starting...' : 'Start Milestone Call'}
            </Button>
          )}

          {hasResult && !passed && canRetry && (
            <Button
              onClick={handleStart}
              disabled={isLoading}
              variant="outline"
              className="gap-2"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              {isLoading ? 'Starting...' : 'Retry Call'}
            </Button>
          )}
        </div>
      </motion.section>

      {/* Call Modal */}
      {callSession && callSession.training_session_id && callSession.ws_url && (
        <CallModal
          isOpen={isModalOpen}
          sessionId={callSession.training_session_id}
          wsUrl={callSession.ws_url}
          personaName={callSession.persona_name || 'Hatch Prospect'}
          objectives={callSession.objectives}
          onClose={handleModalClose}
          onComplete={handleCallComplete}
        />
      )}
    </>
  );
}
