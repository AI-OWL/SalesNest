'use client';

import { motion } from 'framer-motion';
import { Phone, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ContentBlock } from '@/features/hatch-learning/api';

interface InlineCallBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onStart: () => void;
  onComplete: () => void;
}

export function InlineCallBlock({
  block,
  isCompleted,
  onStart,
  onComplete,
}: InlineCallBlockProps) {
  const content = block.content as Record<string, unknown> | null;
  const objectives = (content?.objectives ?? []) as string[];

  return (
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
            {block.title ?? 'AI Call Practice'}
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
              onClick={onStart}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors"
            >
              <Phone className="w-4 h-4" />
              Start Call
            </button>
          ) : (
            <p className="mt-3 text-sm font-medium text-success">
              Call completed
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
