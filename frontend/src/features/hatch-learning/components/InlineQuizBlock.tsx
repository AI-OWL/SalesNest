'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ContentBlock } from '@/features/hatch-learning/api';

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_answer: string;
}

interface InlineQuizBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onSubmit: (answers: Array<{ question_id: string; selected_answer: string }>) => void;
}

function normalizeQuestions(content: Record<string, unknown> | null, blockId: string): QuizQuestion[] {
  if (!content) return [];

  // Handle multi-question format: { questions: [...] }
  if (content.questions && Array.isArray(content.questions)) {
    return (content.questions as Array<Record<string, unknown>>).map((q, idx) => ({
      id: (q.id as string) || `${blockId}-q${idx}`,
      question: q.question as string,
      options: q.options as string[],
      correct_answer: q.correct_answer as string ||
        (q.options as string[])[q.correct_index as number] || '',
    }));
  }

  // Handle single-question format: { question, options, correct_index }
  if (content.question && content.options) {
    const options = content.options as string[];
    const correctIndex = content.correct_index as number;
    return [{
      id: `${blockId}-q0`,
      question: content.question as string,
      options: options,
      correct_answer: options[correctIndex] || '',
    }];
  }

  return [];
}

export function InlineQuizBlock({
  block,
  isCompleted,
  onSubmit,
}: InlineQuizBlockProps) {
  const content = block.content as Record<string, unknown> | null;
  const questions = normalizeQuestions(content, block.id);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const allAnswered = questions.every((q) => selectedAnswers[q.id]);

  function handleSelect(questionId: string, option: string) {
    if (submitted || isCompleted) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: option }));
  }

  function handleSubmit() {
    if (!allAnswered || submitted || isCompleted) return;

    const answers = questions.map((q) => ({
      question_id: q.id,
      selected_answer: selectedAnswers[q.id],
    }));

    setSubmitted(true);
    onSubmit(answers);
  }

  const showFeedback = submitted || isCompleted;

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
      {/* Completed overlay indicator */}
      {isCompleted && (
        <div className="absolute top-4 right-4">
          <CheckCircle2 className="w-5 h-5 text-success" />
        </div>
      )}

      {/* Title */}
      {block.title && (
        <h3 className="text-lg font-semibold text-foreground mb-4">
          {block.title}
        </h3>
      )}

      {/* No questions fallback */}
      {questions.length === 0 && (
        <div className="text-sm text-muted-foreground italic">
          No quiz questions configured.
        </div>
      )}

      {/* Questions */}
      <div className="flex flex-col gap-6">
        {questions.map((question, qIndex) => {
          const selected = selectedAnswers[question.id];
          const isCorrect = selected === question.correct_answer;

          return (
            <div key={question.id} className="flex flex-col gap-3">
              <p className="text-sm font-medium text-foreground">
                {qIndex + 1}. {question.question}
              </p>

              <div className="flex flex-col gap-2">
                {question.options.map((option) => {
                  const isSelected = selected === option;
                  const isOptionCorrect = option === question.correct_answer;

                  let optionStyle = 'border-border bg-transparent hover:border-primary/40';
                  if (isSelected && !showFeedback) {
                    optionStyle = 'border-primary bg-primary/10';
                  }
                  if (showFeedback && isSelected && isOptionCorrect) {
                    optionStyle = 'border-success bg-success/10';
                  }
                  if (showFeedback && isSelected && !isOptionCorrect) {
                    optionStyle = 'border-destructive bg-destructive/10';
                  }
                  if (showFeedback && !isSelected && isOptionCorrect) {
                    optionStyle = 'border-success/50 bg-success/5';
                  }

                  return (
                    <button
                      key={option}
                      onClick={() => handleSelect(question.id, option)}
                      disabled={submitted || isCompleted}
                      className={cn(
                        'flex items-center gap-3 w-full px-4 py-3 rounded-lg border text-left text-sm transition-colors',
                        optionStyle,
                        (submitted || isCompleted) && 'cursor-default',
                      )}
                    >
                      <div
                        className={cn(
                          'flex-shrink-0 w-4 h-4 rounded-full border-2',
                          isSelected
                            ? 'border-primary bg-primary'
                            : 'border-muted-foreground/40',
                        )}
                      >
                        {isSelected && (
                          <div className="w-full h-full rounded-full bg-primary" />
                        )}
                      </div>
                      <span className="text-foreground">{option}</span>
                      {showFeedback && isSelected && isOptionCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-success ml-auto flex-shrink-0" />
                      )}
                      {showFeedback && isSelected && !isOptionCorrect && (
                        <XCircle className="w-4 h-4 text-destructive ml-auto flex-shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Per-question feedback */}
              {showFeedback && selected && (
                <p
                  className={cn(
                    'text-xs font-medium',
                    isCorrect ? 'text-success' : 'text-destructive',
                  )}
                >
                  {isCorrect ? 'Correct!' : `Incorrect. The correct answer is: ${question.correct_answer}`}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Submit button */}
      {!isCompleted && !submitted && (
        <button
          onClick={handleSubmit}
          disabled={!allAnswered}
          className={cn(
            'mt-6 w-full py-3 rounded-lg text-sm font-semibold transition-colors',
            allAnswered
              ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
              : 'bg-muted text-muted-foreground cursor-not-allowed',
          )}
        >
          Submit Answers
        </button>
      )}
    </motion.div>
  );
}
