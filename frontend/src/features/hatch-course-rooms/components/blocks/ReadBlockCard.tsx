'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Volume2, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReadBlock as ReadBlockType } from '../../types';

interface ReadBlockCardProps {
  block: ReadBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function ReadBlockCard({ block, isCompleted, onMarkComplete }: ReadBlockCardProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [conceptIndex, setConceptIndex] = useState(0);
  const concepts = block.content.concepts ?? [];
  const examples = block.content.examples ?? [];
  const hasConcepts = concepts.length > 0;

  return (
    <Card
      className={cn(
        'rounded-2xl border shadow-soft overflow-hidden transition-all duration-200',
        isCompleted && 'border-success/30 bg-success/5'
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-foreground">{block.title}</h3>
          {isCompleted && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4" />
              Done
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-0">
        {/* Body */}
        <p className="text-sm leading-relaxed text-muted-foreground">
          {block.content.body}
        </p>

        {/* Concept cards / progress dots (1 idea per card) */}
        {hasConcepts && (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Concepts
            </p>
            <div className="flex gap-2 flex-wrap">
              {concepts.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setConceptIndex(i)}
                  className={cn(
                    'h-2 w-2 rounded-full transition-colors',
                    conceptIndex === i ? 'bg-primary scale-125' : 'bg-muted-foreground/40'
                  )}
                  aria-label={`Concept ${i + 1}`}
                />
              ))}
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-foreground">
              {concepts[conceptIndex]}
            </div>
          </div>
        )}

        {/* Expand/collapse Examples */}
        {examples.length > 0 && (
          <div className="rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setExamplesOpen(!examplesOpen)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/50 transition-colors rounded-xl"
            >
              Examples
              {examplesOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            <AnimatePresence>
              {examplesOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <ul className="list-disc pl-6 pr-4 pb-4 space-y-2 text-sm text-muted-foreground">
                    {examples.map((ex, i) => (
                      <li key={i}>{ex}</li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Key takeaway callout */}
        {block.content.keyTakeaway && (
          <div className="rounded-xl border border-primary/20 bg-primary/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">
              Key takeaway
            </p>
            <p className="text-sm text-foreground">{block.content.keyTakeaway}</p>
          </div>
        )}

        {/* Inline audio placeholder (UI only) */}
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="rounded-lg gap-2" disabled>
            <Volume2 className="h-4 w-4" />
            Listen
          </Button>
          <span className="text-xs text-muted-foreground">Audio not available</span>
        </div>

        {!isCompleted && (
          <Button className="w-full rounded-xl" onClick={onMarkComplete}>
            Mark complete
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
