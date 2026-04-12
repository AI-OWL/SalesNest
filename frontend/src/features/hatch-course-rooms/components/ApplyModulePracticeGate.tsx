'use client';

import { useCallback, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Phone, Sparkles, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  completeModulePracticeApi,
  startModulePractice,
  type CallStartResult,
} from '@/features/hatch-learning/api';
import { CallModal } from '@/features/hatch-learning/components/CallModal';
import type { EndOfModulePracticeConfig, ModulePracticeProgress } from '../types';

interface ApplyModulePracticeGateProps {
  moduleId: string;
  moduleTitle: string;
  config: EndOfModulePracticeConfig;
  progress: ModulePracticeProgress | null | undefined;
  /** Called after each scored attempt so parent can refetch module progress. */
  onAfterAttempt?: () => Promise<void>;
  /** Called when the learner meets the pass threshold for this gate. */
  onPassed: () => void;
  onSkip?: () => void;
}

export function ApplyModulePracticeGate({
  moduleId,
  moduleTitle,
  config,
  progress,
  onAfterAttempt,
  onPassed,
  onSkip,
}: ApplyModulePracticeGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [callSession, setCallSession] = useState<CallStartResult | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const requiredScore =
    typeof config.required_score === 'number' && !Number.isNaN(config.required_score)
      ? config.required_score
      : 70;

  const maxAttempts =
    typeof config.max_attempts === 'number' && config.max_attempts > 0
      ? config.max_attempts
      : 3;

  const attempts = progress?.attempts ?? 0;
  const atLimit = attempts >= maxAttempts && maxAttempts > 0;

  const scenario =
    (typeof config.scenario_description === 'string' && config.scenario_description) ||
    (typeof config.scenario === 'string' && config.scenario) ||
    `Apply what you learned in «${moduleTitle}» in a short live practice with realistic objections.`;

  const focusList: string[] = Array.isArray(config.focus_skills)
    ? config.focus_skills.filter(Boolean).map(String)
    : Array.isArray(config.objectives)
      ? config.objectives.filter(Boolean).map(String)
      : [];

  const handleStart = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await startModulePractice(moduleId);
      if (result.error || !result.data?.training_session_id || !result.data?.ws_url) {
        setError(result.error ?? 'Could not start practice session');
        return;
      }
      setCallSession(result.data);
      setModalOpen(true);
    } finally {
      setLoading(false);
    }
  }, [moduleId]);

  const handleCallComplete = useCallback(
    async (result: { score: number; passed: boolean }) => {
      setModalOpen(false);
      setCallSession(null);
      const passed = result.score >= requiredScore;
      const apiRes = await completeModulePracticeApi(moduleId, {
        score: result.score,
        passed,
      });
      if (apiRes.error) {
        setError(apiRes.error);
        return;
      }
      if (onAfterAttempt) {
        await onAfterAttempt();
      }
      if (!apiRes.data?.passed) {
        setError(
          `You scored ${Math.round(result.score)}%. Reach at least ${requiredScore}% to continue.`
        );
        return;
      }
      onPassed();
    },
    [moduleId, onAfterAttempt, onPassed, requiredScore]
  );

  const handleModalClose = useCallback(() => {
    setModalOpen(false);
    setCallSession(null);
  }, []);

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="mx-auto max-w-lg rounded-2xl border border-hatchFlow-accent/25 bg-gradient-to-b from-card to-muted/40 p-6 shadow-lg"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-hatchFlow-accent/15">
            <Sparkles className="h-5 w-5 text-hatchFlow-accent" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground">Apply what you learned</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              One short voice practice to lock in this module before you continue.
            </p>
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-border bg-background/60 p-4 text-sm leading-relaxed text-foreground/90">
          {scenario}
        </p>

        {focusList.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Target className="h-3.5 w-3.5" />
              Focus
            </h3>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {focusList.map((f) => (
                <li key={f} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-hatchFlow-accent" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>
            Pass at <strong className="text-foreground">{requiredScore}%</strong> or higher
          </span>
          <span className="text-border">·</span>
          <span>
            Attempts: {attempts}
            {maxAttempts ? ` / ${maxAttempts}` : ''}
          </span>
        </div>

        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Button
            className="gap-2 rounded-xl"
            disabled={loading || atLimit}
            onClick={() => void handleStart()}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
            {atLimit ? 'Max attempts reached' : loading ? 'Starting…' : 'Start practice call'}
          </Button>
          {onSkip && (
            <Button type="button" variant="ghost" className="rounded-xl text-muted-foreground" onClick={onSkip}>
              Back
            </Button>
          )}
        </div>
        {atLimit && (
          <p className="mt-3 text-xs text-amber-600 dark:text-amber-400">
            You&apos;ve reached the configured attempt limit. Ask your admin to adjust module metadata or
            reset progress if needed.
          </p>
        )}
      </motion.section>

      {callSession?.training_session_id && callSession.ws_url && (
        <CallModal
          isOpen={modalOpen}
          sessionId={callSession.training_session_id}
          wsUrl={callSession.ws_url}
          personaName={callSession.persona_name || 'Prospect'}
          objectives={callSession.objectives?.length ? callSession.objectives : focusList}
          passThreshold={requiredScore}
          title="Apply what you learned"
          onClose={handleModalClose}
          onComplete={(r) => void handleCallComplete(r)}
        />
      )}
    </>
  );
}
