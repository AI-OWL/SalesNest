'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { QuizBlock as QuizBlockType } from '../../types';

interface QuizBlockCardProps {
  block: QuizBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function QuizBlockCard({ block, isCompleted, onMarkComplete }: QuizBlockCardProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [feedbackShown, setFeedbackShown] = useState(false);
  const [confidence, setConfidence] = useState(50);

  const { scenario, options, correctIndex, feedbackRight, feedbackWrong } = block.content;
  const isCorrect = selectedIndex === correctIndex;
  const hasAnswered = selectedIndex !== null;

  const handleSelect = (index: number) => {
    if (feedbackShown) return;
    setSelectedIndex(index);
    setFeedbackShown(true);
  };

  const handleTryAgain = () => {
    setSelectedIndex(null);
    setFeedbackShown(false);
  };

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
        <p className="text-sm font-medium text-foreground">
          Choose the best reply
        </p>
        <div className="rounded-xl border border-border bg-muted/20 p-4">
          <p className="text-sm text-muted-foreground italic">&ldquo;{scenario}&rdquo;</p>
        </div>

        <div className="space-y-2" role="group" aria-label="Response options">
          {options.map((option, index) => {
            const selected = selectedIndex === index;
            const showCorrect = feedbackShown && index === correctIndex;
            const showWrong = feedbackShown && selected && !isCorrect;
            const disabled = feedbackShown;

            return (
              <button
                key={index}
                type="button"
                onClick={() => handleSelect(index)}
                disabled={disabled}
                className={cn(
                  'w-full rounded-xl border-2 px-4 py-3 text-left text-sm transition-all duration-200',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                  !feedbackShown && 'hover:border-primary/50 hover:bg-primary/5 cursor-pointer',
                  selected && !feedbackShown && 'border-primary bg-primary/10',
                  showCorrect && 'border-success bg-success/10',
                  showWrong && 'border-destructive bg-destructive/10',
                  feedbackShown && !selected && !showCorrect && 'opacity-60 border-border',
                  disabled && 'cursor-default'
                )}
              >
                <span className="flex items-center gap-2">
                  {showCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />}
                  {showWrong && selected && <XCircle className="h-4 w-4 shrink-0 text-destructive" />}
                  {option}
                </span>
              </button>
            );
          })}
        </div>

        {/* Immediate feedback */}
        {feedbackShown && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              'rounded-xl border p-4 text-sm',
              isCorrect ? 'border-success/30 bg-success/5' : 'border-destructive/20 bg-destructive/5'
            )}
          >
            <p className={cn('font-medium', isCorrect ? 'text-success' : 'text-destructive')}>
              {isCorrect ? feedbackRight ?? 'Correct!' : feedbackWrong ?? 'Not quite.'}
            </p>
            {!isCorrect && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3 gap-2 rounded-lg"
                onClick={handleTryAgain}
              >
                <RotateCcw className="h-4 w-4" />
                Try again
              </Button>
            )}
          </motion.div>
        )}

        {/* Confidence slider (UI only) */}
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Confidence (0–100)</Label>
          <input
            type="range"
            min={0}
            max={100}
            value={confidence}
            onChange={(e) => setConfidence(Number(e.target.value))}
            className="w-full h-2 rounded-full appearance-none bg-muted accent-primary"
          />
          <span className="text-xs text-muted-foreground">{confidence}%</span>
        </div>

        {!isCompleted && feedbackShown && (
          <Button className="w-full rounded-xl" onClick={onMarkComplete}>
            Mark complete
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
