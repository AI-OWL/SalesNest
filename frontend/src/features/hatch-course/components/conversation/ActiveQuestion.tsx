'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { WizardQuestion } from '@/store/hatchCourseStore';

interface ActiveQuestionProps {
  question: WizardQuestion;
  onSubmit: (answer: string) => void;
  loading?: boolean;
  className?: string;
}

export function ActiveQuestion({
  question,
  onSubmit,
  loading = false,
  className,
}: ActiveQuestionProps) {
  const [textAnswer, setTextAnswer] = useState('');
  const [selectedOption, setSelectedOption] = useState('');
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);

  const handleSubmit = () => {
    let answer = '';
    if (question.input_type === 'text') {
      answer = textAnswer.trim();
    } else if (question.input_type === 'select') {
      answer = selectedOption;
    } else if (question.input_type === 'multiselect') {
      answer = selectedOptions.join(', ');
    }

    if (!answer) return;
    onSubmit(answer);
    setTextAnswer('');
    setSelectedOption('');
    setSelectedOptions([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && question.input_type === 'text') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleToggleMultiselect = (option: string) => {
    setSelectedOptions((prev) =>
      prev.includes(option)
        ? prev.filter((o) => o !== option)
        : [...prev, option]
    );
  };

  const isValid = (): boolean => {
    if (question.input_type === 'text') return textAnswer.trim().length > 0;
    if (question.input_type === 'select') return selectedOption.length > 0;
    if (question.input_type === 'multiselect') return selectedOptions.length > 0;
    return false;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn('space-y-4', className)}
    >
      <h2 className="text-base font-semibold leading-snug tracking-tight text-foreground sm:text-[17px]">
        {question.question}
      </h2>

      {question.input_type === 'text' && (
        <textarea
          value={textAnswer}
          onChange={(e) => setTextAnswer(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type your answer..."
          rows={4}
          disabled={loading}
          className={cn(
            'w-full resize-none rounded-[10px] border border-border bg-muted/25 px-3.5 py-2.5 text-sm leading-relaxed',
            'text-foreground placeholder:text-muted-foreground',
            'transition-colors focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-ring/60',
            'disabled:cursor-not-allowed disabled:opacity-50',
            'dark:border-white/10 dark:bg-[var(--sn-bg-deep)]',
          )}
        />
      )}

      {question.input_type === 'select' && question.options && (
        <div className="flex flex-col gap-2">
          {question.options.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSelectedOption(option)}
              disabled={loading}
              className={cn(
                'w-full text-left px-4 py-3 rounded-lg border transition-all',
                'text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed',
                selectedOption === option
                  ? 'border-primary/40 bg-primary/[0.08] text-foreground'
                  : 'border-border/80 bg-muted/20 text-foreground hover:border-border hover:bg-muted/35 dark:bg-transparent dark:hover:bg-white/[0.04]'
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    'w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center',
                    selectedOption === option
                      ? 'border-primary'
                      : 'border-muted-foreground/40'
                  )}
                >
                  {selectedOption === option && (
                    <span className="w-2 h-2 rounded-full bg-primary" />
                  )}
                </span>
                {option}
              </span>
            </button>
          ))}
        </div>
      )}

      {question.input_type === 'multiselect' && question.options && (
        <div className="flex flex-col gap-2">
          {question.options.map((option) => {
            const isSelected = selectedOptions.includes(option);
            return (
              <button
                key={option}
                type="button"
                onClick={() => handleToggleMultiselect(option)}
                disabled={loading}
                className={cn(
                  'w-full text-left px-4 py-3 rounded-lg border transition-all',
                  'text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed',
                  isSelected
                    ? 'border-primary/40 bg-primary/[0.08] text-foreground'
                    : 'border-border/80 bg-muted/20 text-foreground hover:border-border hover:bg-muted/35 dark:bg-transparent dark:hover:bg-white/[0.04]'
                )}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={cn(
                      'w-4 h-4 rounded-sm border-2 flex-shrink-0 flex items-center justify-center',
                      isSelected
                        ? 'border-primary bg-primary'
                        : 'border-muted-foreground/40'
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

      <Button
        onClick={handleSubmit}
        disabled={!isValid() || loading}
        className={cn(
          'gap-2 shadow-none transition-opacity hover:translate-y-0 active:translate-y-0',
          'bg-[var(--sn-red,hsl(var(--primary)))] text-white hover:bg-[var(--sn-red-hover,hsl(var(--primary)))] hover:opacity-95',
        )}
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Thinking...
          </>
        ) : (
          <>
            Continue
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </Button>
    </motion.div>
  );
}
