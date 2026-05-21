'use client';

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Phone, CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ContentBlock, CallStartResult } from '@/features/hatch-learning/api';
import { CallModal } from './CallModal';

interface InlineCallBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onStart: () => Promise<CallStartResult | null>;
  onComplete: (data: { score?: number; objectives_met?: Record<string, unknown>; duration_seconds?: number }) => void;
}

export function InlineCallBlock({
  block,
  isCompleted,
  onStart,
  onComplete,
}: InlineCallBlockProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [callSession, setCallSession] = useState<CallStartResult | null>(null);

  const content = block.content as Record<string, unknown> | null;
  const objectives = (content?.objectives ?? []) as string[];

  const handleStartCall = useCallback(async () => {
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
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className={cn(
          'relative rounded-xl border bg-card p-6',
          isCompleted ? 'border-success/30' : 'border-border',
        )}
      >
        {/* Completed indicator */}
        {isCompleted && (
          <div className="absolute top-4 right-4">
            <CheckCircle2 className="w-5 h-5 text-success" />
          </div>
        )}

        <div className="flex items-start gap-4">
          {/* Phone icon */}
          <div
            className={cn(
              'flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center',
              isCompleted
                ? 'bg-success text-success-foreground'
                : 'bg-primary text-primary-foreground',
            )}
          >
            <Phone className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0">
            {/* Title */}
            <h3 className="text-lg font-semibold text-foreground">
              {block.title ?? 'Hatch Call Practice'}
            </h3>

            {/* Objectives */}
            {objectives.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  Objectives
                </p>
                <ul className="flex flex-col gap-1.5">
                  {objectives.map((objective, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-2 text-sm text-muted-foreground"
                    >
                      <span className="flex-shrink-0 text-primary mt-0.5">
                        &bull;
                      </span>
                      {objective}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Action buttons */}
            {!isCompleted ? (
              <button
                onClick={handleStartCall}
                disabled={isLoading}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                {isLoading ? 'Starting...' : 'Start Call'}
              </button>
            ) : (
              <p className="mt-3 text-sm font-medium text-success">
                Call completed
              </p>
            )}
          </div>
        </div>
      </motion.div>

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
