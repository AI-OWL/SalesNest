'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Sparkles, ArrowRight, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  useHatchCourseStore,
  type CourseScaffolding,
} from '@/store/hatchCourseStore';

interface CourseWizardProps {
  courseId: string;
  onScaffoldingGenerated: (scaffolding: CourseScaffolding) => void;
}

export function CourseWizard({
  courseId,
  onScaffoldingGenerated,
}: CourseWizardProps) {
  const {
    wizardQuestion,
    wizardLoading,
    scaffolding,
    wizardAnswers,
    wizardCourseId,
    error,
    clearError,
    reset,
    startWizard,
    submitWizardAnswer,
    forceGenerateScaffolding,
  } = useHatchCourseStore();

  const [currentAnswer, setCurrentAnswer] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);

  // Start the wizard on mount — ref guard prevents double-invocation in React StrictMode
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    startWizard();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify parent when scaffolding is generated
  useEffect(() => {
    if (scaffolding) {
      onScaffoldingGenerated(scaffolding);
    }
  }, [scaffolding, onScaffoldingGenerated]);

  const handleSubmitAnswer = () => {
    if (!wizardQuestion) return;

    let answer = '';
    if (wizardQuestion.input_type === 'text') {
      answer = currentAnswer.trim();
    } else if (wizardQuestion.input_type === 'select') {
      answer = currentAnswer;
    } else if (wizardQuestion.input_type === 'multiselect') {
      answer = selectedOptions.join(', ');
    }

    if (!answer) return;

    submitWizardAnswer(answer);
    setCurrentAnswer('');
    setSelectedOptions([]);
  };

  const handleSelectOption = (option: string) => {
    setCurrentAnswer(option);
  };

  const handleToggleMultiselect = (option: string) => {
    setSelectedOptions((prev) =>
      prev.includes(option)
        ? prev.filter((o) => o !== option)
        : [...prev, option],
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && wizardQuestion?.input_type === 'text') {
      e.preventDefault();
      handleSubmitAnswer();
    }
  };

  const isAnswerValid = (): boolean => {
    if (!wizardQuestion) return false;
    if (wizardQuestion.input_type === 'text') return currentAnswer.trim().length > 0;
    if (wizardQuestion.input_type === 'select') return currentAnswer.length > 0;
    if (wizardQuestion.input_type === 'multiselect') return selectedOptions.length > 0;
    return false;
  };

  const progressPercent = wizardQuestion
    ? Math.round(
        ((wizardQuestion.question_number - 1) / wizardQuestion.total_expected) * 100,
      )
    : 0;

  const canForceGenerate = wizardAnswers.length >= 5;

  // Loading state
  if (wizardLoading && !wizardQuestion) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <Loader2 className="w-8 h-8 animate-spin text-[color:var(--blue)]" />
        <p className="text-sm text-muted-foreground">
          Preparing your course wizard...
        </p>
      </div>
    );
  }

  // Error state
  if (error && !wizardQuestion) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <AlertCircle className="w-8 h-8 text-destructive" />
        <p className="text-sm text-destructive">{error}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            clearError();
            reset();
            startWizard();
          }}
        >
          Try Again
        </Button>
      </div>
    );
  }

  if (!wizardQuestion) return null;

  return (
    <div className="flex flex-col gap-6 w-full max-w-2xl mx-auto">
      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Question {wizardQuestion.question_number} of{' '}
            {wizardQuestion.total_expected}
          </span>
          <span>{progressPercent}%</span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
          <button
            onClick={clearError}
            className="ml-auto text-xs underline hover:no-underline"
          >
            Dismiss
          </button>
        </motion.div>
      )}

      {/* Question area with slide animation */}
      <AnimatePresence mode="wait">
        <motion.div
          key={wizardQuestion.question_number}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -24 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="space-y-5"
        >
          {/* Question text */}
          <h2 className="text-xl font-semibold text-foreground">
            {wizardQuestion.question}
          </h2>

          {/* Text input */}
          {wizardQuestion.input_type === 'text' && (
            <textarea
              value={currentAnswer}
              onChange={(e) => setCurrentAnswer(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your answer..."
              rows={4}
              className={cn(
                'w-full rounded-lg border border-border bg-background px-4 py-3',
                'text-foreground placeholder:text-muted-foreground',
                'focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary',
                'resize-none transition-colors',
              )}
            />
          )}

          {/* Select (radio) input */}
          {wizardQuestion.input_type === 'select' &&
            wizardQuestion.options && (
              <div className="flex flex-col gap-2">
                {wizardQuestion.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleSelectOption(option)}
                    className={cn(
                      'w-full text-left px-4 py-3 rounded-lg border transition-all',
                      'text-sm font-medium',
                      currentAnswer === option
                        ? 'border-primary bg-primary/10 text-foreground shadow-sm'
                        : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-surface-alt',
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={cn(
                          'w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center',
                          currentAnswer === option
                            ? 'border-primary'
                            : 'border-muted-foreground/40',
                        )}
                      >
                        {currentAnswer === option && (
                          <span className="w-2 h-2 rounded-full bg-primary" />
                        )}
                      </span>
                      {option}
                    </span>
                  </button>
                ))}
              </div>
            )}

          {/* Multiselect (checkbox) input */}
          {wizardQuestion.input_type === 'multiselect' &&
            wizardQuestion.options && (
              <div className="flex flex-col gap-2">
                {wizardQuestion.options.map((option) => {
                  const isSelected = selectedOptions.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => handleToggleMultiselect(option)}
                      className={cn(
                        'w-full text-left px-4 py-3 rounded-lg border transition-all',
                        'text-sm font-medium',
                        isSelected
                          ? 'border-primary bg-primary/10 text-foreground shadow-sm'
                          : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-surface-alt',
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={cn(
                            'w-4 h-4 rounded-sm border-2 flex-shrink-0 flex items-center justify-center',
                            isSelected
                              ? 'border-primary bg-primary'
                              : 'border-muted-foreground/40',
                          )}
                        >
                          {isSelected && (
                            <svg
                              className="w-3 h-3 text-primary-foreground"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                          )}
                        </span>
                        {option}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
        </motion.div>
      </AnimatePresence>

      {/* Action buttons */}
      <div className="flex items-center gap-3 pt-2">
        <Button
          onClick={handleSubmitAnswer}
          disabled={!isAnswerValid() || wizardLoading}
          className="gap-2"
        >
          {wizardLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Thinking...
            </>
          ) : (
            <>
              Next
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </Button>

        {canForceGenerate && (
          <Button
            variant="outline"
            onClick={forceGenerateScaffolding}
            disabled={wizardLoading}
            className="gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Generate Now
          </Button>
        )}
      </div>
    </div>
  );
}