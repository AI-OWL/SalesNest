'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, RotateCcw, Brain, ChevronRight, AlertCircle, Sparkles } from 'lucide-react';
import type { QuizBlock as QuizBlockType, QuizQuestion } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface QuizBlockCardProps {
  block: QuizBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

function normalizeQuestions(block: QuizBlockType): QuizQuestion[] {
  if (block.content.questions && block.content.questions.length > 0) return block.content.questions;
  const { scenario, options, correctIndex, feedbackRight, feedbackWrong } = block.content;
  if (scenario && options && correctIndex !== undefined)
    return [{ scenario, options, correctIndex, feedbackRight, feedbackWrong }];
  return [];
}

export function QuizBlockCard({ block, isCompleted, onMarkComplete }: QuizBlockCardProps) {
  const questions = useMemo(() => normalizeQuestions(block), [block]);
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);

  const q = questions[qIdx];
  const isMulti = questions.length > 1;
  const isCorrect = q && selected === q.correctIndex;
  const isLast = qIdx === questions.length - 1;

  const handleSelect = (i: number) => {
    if (showFeedback || !q) return;
    setSelected(i);
    setShowFeedback(true);
  };

  const handleRetry = () => {
    setSelected(null);
    setShowFeedback(false);
  };

  const handleNext = () => {
    if (isLast) {
      onMarkComplete();
    } else {
      setQIdx((i) => i + 1);
      setSelected(null);
      setShowFeedback(false);
    }
  };

  if (questions.length === 0) return null;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Brain className="w-5 h-5 text-accent" />}
        title={block.title}
        subtitle={isMulti ? `Question ${qIdx + 1} of ${questions.length}` : undefined}
        isCompleted={isCompleted}
      />

      {/* Progress bar for multi-question */}
      {isMulti && (
        <div className="flex gap-2">
          {questions.map((_, i) => (
            <div
              key={i}
              className="flex-1 h-2 rounded-full transition-all duration-500"
              style={{
                background: i < qIdx
                  ? 'hsl(var(--success))'
                  : i === qIdx
                  ? 'linear-gradient(90deg, hsl(var(--accent)), hsl(var(--accent) / 0.7))'
                  : 'hsl(var(--muted))',
                boxShadow: i === qIdx ? '0 0 12px hsl(var(--accent) / 0.4)' : 'none',
              }}
            />
          ))}
        </div>
      )}

      {/* Instructions */}
      <div className="rounded-xl p-4 flex items-center gap-3 bg-accent/5 border border-accent/10">
        <AlertCircle className="w-5 h-5 flex-shrink-0 text-accent" />
        <p className="text-sm font-semibold text-foreground">Choose the best reply</p>
      </div>

      {/* Scenario quote */}
      <div
        className="rounded-2xl p-6 relative overflow-hidden shadow-sm bg-accent/5 border-[1.5px] border-accent/20"
      >
        <div
          className="absolute top-4 left-4 text-7xl font-serif leading-none select-none opacity-20 text-accent"
        >
          &ldquo;
        </div>

        <div className="relative pl-8">
          <p className="text-sm italic leading-relaxed text-muted-foreground">
            {q.scenario}
          </p>
        </div>

        <div className="absolute bottom-0 right-0 w-24 h-24 rounded-tl-full" style={{ background: 'linear-gradient(to top-left, hsl(var(--accent) / 0.1), transparent)' }} />
      </div>

      {/* Options */}
      <div className="space-y-3">
        {q.options.map((opt, i) => {
          const isSel = selected === i;
          const isCorr = showFeedback && i === q.correctIndex;
          const isWrong = showFeedback && isSel && !isCorrect;
          const dimmed = showFeedback && !isSel && !isCorr;

          let borderClass = 'border-border';
          let bgStyle = 'transparent';
          let shadow = 'none';
          if (isCorr) {
            borderClass = 'border-success';
            bgStyle = 'hsl(var(--success) / 0.08)';
            shadow = '0 0 0 3px hsl(var(--success) / 0.15)';
          } else if (isWrong) {
            borderClass = 'border-destructive';
            bgStyle = 'hsl(var(--destructive) / 0.08)';
            shadow = '0 0 0 3px hsl(var(--destructive) / 0.15)';
          } else if (isSel && !showFeedback) {
            borderClass = 'border-accent';
            bgStyle = 'hsl(var(--accent) / 0.08)';
            shadow = '0 0 0 3px hsl(var(--accent) / 0.15)';
          }

          return (
            <motion.button
              key={i}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: dimmed ? 0.4 : 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              type="button"
              onClick={() => handleSelect(i)}
              disabled={showFeedback}
              className={`w-full text-left rounded-xl px-5 py-4 transition-all duration-300 hover:scale-[1.01] border-2 ${borderClass}`}
              style={{
                background: bgStyle,
                boxShadow: shadow,
                cursor: showFeedback ? 'default' : 'pointer',
              }}
            >
              <span className="flex items-center gap-4">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 transition-all"
                  style={{
                    background: isCorr
                      ? 'linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))'
                      : isWrong
                      ? 'linear-gradient(135deg, hsl(var(--destructive)), hsl(var(--destructive) / 0.8))'
                      : 'hsl(var(--muted))',
                    color: isCorr || isWrong ? 'hsl(var(--success-foreground))' : isSel ? 'hsl(var(--accent))' : 'hsl(var(--muted-foreground))',
                    boxShadow: (isCorr || isWrong) ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  {isCorr ? (
                    <CheckCircle2 className="w-5 h-5" strokeWidth={3} />
                  ) : isWrong ? (
                    <XCircle className="w-5 h-5" strokeWidth={3} />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </span>
                <span className="font-medium flex-1 text-foreground">{opt}</span>
                {isCorr && <Sparkles className="w-4 h-4 text-success" />}
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* Feedback */}
      {showFeedback && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, type: 'spring' }}
          className={`rounded-2xl p-6 shadow-xl border-2 ${
            isCorrect ? 'bg-success/10 border-success/30' : 'bg-destructive/10 border-destructive/30'
          }`}
        >
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg"
              style={{
                background: isCorrect
                  ? 'linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))'
                  : 'linear-gradient(135deg, hsl(var(--destructive)), hsl(var(--destructive) / 0.8))',
              }}
            >
              {isCorrect ? (
                <CheckCircle2 className="w-6 h-6 text-success-foreground" strokeWidth={3} />
              ) : (
                <XCircle className="w-6 h-6 text-destructive-foreground" strokeWidth={3} />
              )}
            </div>

            <div className="flex-1">
              <p className={`text-lg font-bold mb-2 ${isCorrect ? 'text-success' : 'text-destructive'}`}>
                {isCorrect ? '✓ Correct!' : '✗ Not quite'}
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {isCorrect ? (q.feedbackRight ?? 'Well done!') : (q.feedbackWrong ?? 'Try a different approach.')}
              </p>

              {!isCorrect && (
                <button
                  onClick={handleRetry}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all hover:scale-105 active:scale-95 shadow-sm bg-accent/10 text-accent border-[1.5px] border-accent/20"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="text-sm">Try again</span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Continue Button */}
      {!isCompleted && showFeedback && isCorrect && (
        <button
          type="button"
          onClick={handleNext}
          className="w-full py-5 px-8 rounded-xl font-bold text-lg text-success-foreground transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl active:scale-[0.98] flex items-center justify-center gap-3 group relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))',
            boxShadow: '0 4px 24px hsl(var(--success) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          <div
            className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
            }}
          />
          <span className="relative">{isLast ? '✓ Continue' : 'Next question'}</span>
          {!isLast && <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform relative" />}
        </button>
      )}
    </div>
  );
}
