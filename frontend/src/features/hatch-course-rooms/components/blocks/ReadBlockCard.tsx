'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReadBlock as ReadBlockType } from '../../types';

interface ReadBlockCardProps {
  block: ReadBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ReadBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: ReadBlockCardProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [conceptIndex, setConceptIndex] = useState(0);
  const concepts = block.content.concepts ?? [];
  const examples = block.content.examples ?? [];
  const hasConcepts = concepts.length > 0;
  const cardClass = darkMode ? 'bg-white border-slate-200 text-slate-900' : '';

  return (
    <Card
      className={cn(
        'rounded-2xl border shadow-soft overflow-hidden transition-all duration-200',
        isCompleted && !darkMode && 'border-violet-200 bg-card',
        isCompleted && darkMode && 'border-violet-200',
        cardClass
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className={cn('text-lg font-semibold', darkMode ? 'text-slate-900' : 'text-foreground')}>{block.title}</h3>
          {isCompleted && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-violet-600">
              <CheckCircle2 className="h-4 w-4" />
              Done
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-0">
        {/* Body */}
        <p className={cn('text-sm leading-relaxed', darkMode ? 'text-slate-600' : 'text-muted-foreground')}>
          {block.content.body}
        </p>

        {/* Concept cards / progress dots (1 idea per card) */}
        {hasConcepts && (
          <div className="space-y-3">
            <p className={cn('text-xs font-semibold uppercase tracking-wider', darkMode ? 'text-slate-500' : 'text-muted-foreground')}>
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
            <div className={cn('rounded-xl border p-4 text-sm', darkMode ? 'border-slate-200 bg-slate-50 text-slate-900' : 'border-border bg-muted/30 text-foreground')}>
              {concepts[conceptIndex]}
            </div>
          </div>
        )}

        {/* Expand/collapse Examples */}
        {examples.length > 0 && (
          <div className={cn('rounded-xl border', darkMode ? 'border-slate-200' : 'border-border')}>
            <button
              type="button"
              onClick={() => setExamplesOpen(!examplesOpen)}
              className={cn('flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium transition-colors rounded-xl', darkMode ? 'text-slate-900 hover:bg-slate-100' : 'text-foreground hover:bg-muted/50')}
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
                  <ul className={cn('list-disc pl-6 pr-4 pb-4 space-y-2 text-sm', darkMode ? 'text-slate-600' : 'text-muted-foreground')}>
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
          <div className={cn('rounded-xl border p-4', darkMode ? 'border-violet-200 bg-violet-50' : 'border-primary/20 bg-primary/10')}>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">
              Key takeaway
            </p>
            <p className={cn('text-sm', darkMode ? 'text-slate-900' : 'text-foreground')}>{block.content.keyTakeaway}</p>
          </div>
        )}

        {!isCompleted && (
          <Button className="w-full rounded-xl" onClick={onMarkComplete}>
            Mark complete
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
