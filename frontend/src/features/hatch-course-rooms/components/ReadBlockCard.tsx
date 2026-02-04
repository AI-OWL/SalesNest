'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ChevronDown, ChevronUp, Volume2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReadBlock as ReadBlockType } from '../types';

interface ReadBlockCardProps {
  block: ReadBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function ReadBlockCard({ block, isCompleted, onMarkComplete }: ReadBlockCardProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const { title, content } = block;
  const { body, concepts = [], examples = [], keyTakeaway } = content;

  return (
    <Card
      className={cn(
        'rounded-2xl border shadow-soft overflow-hidden',
        isCompleted && 'border-success/30 bg-success/5'
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-foreground">{title}</h3>
          {isCompleted && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4" />
              Done
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        {/* Concept cards / sections */}
        {concepts.length > 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {concepts.map((concept, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-border bg-muted/30 p-3 text-sm text-foreground"
                >
                  <span className="font-medium text-primary">{i + 1}.</span> {concept}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
        )}

        {/* Expand/collapse Examples */}
        {examples.length > 0 && (
          <div className="rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setExamplesOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/50 rounded-t-xl"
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
                  <ul className="list-disc list-inside space-y-2 px-4 pb-3 text-sm text-muted-foreground">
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
        {keyTakeaway && (
          <div className="rounded-xl border border-primary/20 bg-primary/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">
              Key takeaway
            </p>
            <p className="text-sm text-foreground">{keyTakeaway}</p>
          </div>
        )}

        {/* Inline audio placeholder (UI only) */}
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-3">
          <Button variant="outline" size="sm" className="rounded-lg gap-2" disabled>
            <Volume2 className="h-4 w-4" />
            Listen (placeholder)
          </Button>
          <span className="text-xs text-muted-foreground">No audio in demo</span>
        </div>

        {!isCompleted && (
          <Button className="w-full rounded-xl mt-2" onClick={onMarkComplete}>
            Mark complete
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
