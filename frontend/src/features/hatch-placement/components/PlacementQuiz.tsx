'use client';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Loader2,
  Send,
} from 'lucide-react';
import { useHatchPlacementStore } from '@/store/hatchPlacementStore';
import type { QuizQuestion } from '@/features/hatch-placement/api';

interface PlacementQuizProps {
  questions: QuizQuestion[];
  className?: string;
}

export function PlacementQuiz({ questions, className }: PlacementQuizProps) {
  const {
    quizAnswers,
    currentQuestionIndex,
    submitting,
    error,
    setQuizAnswer,
    nextQuestion,
    prevQuestion,
    goToQuestion,
    submitQuiz,
    clearError,
  } = useHatchPlacementStore();

  const question = questions[currentQuestionIndex];
  const totalQuestions = questions.length;
  const answeredCount = Object.keys(quizAnswers).length;
  const allAnswered = answeredCount === totalQuestions;
  const selectedOption = quizAnswers[currentQuestionIndex];

  const handleSubmit = async () => {
    clearError();
    await submitQuiz();
  };

  if (!question) return null;

  return (
    <div className={cn('max-w-3xl mx-auto space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            Knowledge Assessment
          </h2>
          <p className="text-sm text-muted-foreground">
            Question {currentQuestionIndex + 1} of {totalQuestions}
          </p>
        </div>
        <div className="text-sm text-muted-foreground">
          {answeredCount}/{totalQuestions} answered
        </div>
      </div>

      {/* Progress dots */}
      <div className="flex gap-1.5 flex-wrap">
        {questions.map((_, i) => {
          const isAnswered = quizAnswers[i] !== undefined;
          const isCurrent = i === currentQuestionIndex;
          return (
            <button
              key={i}
              onClick={() => goToQuestion(i)}
              className={cn(
                'w-7 h-7 rounded-full text-xs font-medium transition-all duration-200',
                isCurrent && 'bg-primary text-primary-foreground scale-110',
                !isCurrent && isAnswered && 'bg-success/20 text-success',
                !isCurrent &&
                  !isAnswered &&
                  'bg-muted text-muted-foreground hover:bg-muted/80'
              )}
            >
              {isAnswered && !isCurrent ? (
                <CheckCircle2 className="w-3.5 h-3.5 mx-auto" />
              ) : (
                i + 1
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Question card */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        <div className="space-y-2">
          <span className="text-xs font-medium text-primary uppercase tracking-wider">
            {question.competency.replace(/_/g, ' ')}
          </span>
          <p className="text-lg font-medium text-foreground">
            {question.question}
          </p>
        </div>

        <div className="space-y-3">
          {question.options.map((option, optIdx) => (
            <button
              key={optIdx}
              onClick={() => setQuizAnswer(currentQuestionIndex, optIdx)}
              className={cn(
                'w-full text-left p-4 rounded-lg border transition-all duration-200',
                selectedOption === optIdx
                  ? 'border-primary bg-primary/5 text-foreground shadow-sm'
                  : 'border-border bg-background text-foreground hover:border-primary/50 hover:bg-primary/5'
              )}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0',
                    selectedOption === optIdx
                      ? 'border-primary bg-primary'
                      : 'border-border'
                  )}
                >
                  {selectedOption === optIdx && (
                    <div className="w-2 h-2 rounded-full bg-primary-foreground" />
                  )}
                </div>
                <span className="text-sm">{option}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          onClick={prevQuestion}
          disabled={currentQuestionIndex === 0}
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Previous
        </Button>

        <div className="flex gap-3">
          {currentQuestionIndex < totalQuestions - 1 ? (
            <Button onClick={nextQuestion}>
              Next
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={!allAnswered || submitting}>
              {submitting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              {submitting ? 'Submitting...' : 'Submit Quiz'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
