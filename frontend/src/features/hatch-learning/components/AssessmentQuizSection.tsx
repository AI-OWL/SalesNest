'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { ClipboardList, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_answer: string;
}

interface AssessmentQuizSectionProps {
  quizConfig: Record<string, unknown> | null;
  progress: {
    passed: boolean | null;
    score: number | null;
    attempts: number;
  };
  canRetry: boolean;
  onSubmit: (answers: Array<{ question_id: string; selected_answer: string }>) => void;
}

export function AssessmentQuizSection({
  quizConfig,
  progress,
  canRetry,
  onSubmit,
}: AssessmentQuizSectionProps) {
  const questions: QuizQuestion[] = Array.isArray(quizConfig?.questions)
    ? (quizConfig.questions as QuizQuestion[])
    : [];

  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [showQuiz, setShowQuiz] = useState(progress.passed === null);

  const hasResult = progress.passed !== null;
  const passed = progress.passed === true;
  const allAnswered = questions.every((q) => selectedAnswers[q.id]);

  function handleSelect(questionId: string, answer: string) {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: answer }));
  }

  function handleSubmit() {
    const answers = questions.map((q) => ({
      question_id: q.id,
      selected_answer: selectedAnswers[q.id] ?? '',
    }));
    onSubmit(answers);
  }

  function handleRetry() {
    setSelectedAnswers({});
    setShowQuiz(true);
  }

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08 },
    },
  };

  const item = {
    hidden: { opacity: 0, y: 16 },
    show: { opacity: 1, y: 0 },
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="w-full rounded-xl border border-border bg-card p-6"
    >
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
          <ClipboardList className="w-5 h-5 text-primary-foreground" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-foreground">Assessment Quiz</h3>
          <p className="text-sm text-muted-foreground">
            {questions.length} question{questions.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {hasResult && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className={cn(
            'mb-5 rounded-lg p-4 border',
            passed
              ? 'bg-success/10 border-success/30'
              : 'bg-destructive/10 border-destructive/30',
          )}
        >
          <div className="flex items-center gap-3">
            {passed ? (
              <CheckCircle2 className="w-6 h-6 text-success" />
            ) : (
              <XCircle className="w-6 h-6 text-destructive" />
            )}
            <div>
              <p className="font-semibold text-foreground">
                {passed ? 'Passed' : 'Not Passed'}
              </p>
              {progress.score !== null && (
                <p className="text-sm text-muted-foreground">
                  Score: {Math.round(progress.score * 100)}%
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                Attempts: {progress.attempts}
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {showQuiz && questions.length > 0 && (
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="space-y-6"
        >
          {questions.map((q, idx) => (
            <motion.div
              key={q.id}
              variants={item}
              className="rounded-lg border border-border bg-background p-4"
            >
              <p className="font-medium text-foreground mb-3">
                <span className="text-muted-foreground mr-2">{idx + 1}.</span>
                {q.question}
              </p>
              <div className="space-y-2">
                {q.options.map((option) => (
                  <label
                    key={option}
                    className={cn(
                      'flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-all text-sm',
                      selectedAnswers[q.id] === option
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/50',
                    )}
                  >
                    <input
                      type="radio"
                      name={`quiz-q-${q.id}`}
                      value={option}
                      checked={selectedAnswers[q.id] === option}
                      onChange={() => handleSelect(q.id, option)}
                      className="accent-primary"
                    />
                    <span className="text-foreground">{option}</span>
                  </label>
                ))}
              </div>
            </motion.div>
          ))}

          <div className="pt-2">
            <Button
              onClick={handleSubmit}
              disabled={!allAnswered}
              className="gap-2"
            >
              <ClipboardList className="w-4 h-4" />
              Submit Answers
            </Button>
          </div>
        </motion.div>
      )}

      {hasResult && !passed && canRetry && !showQuiz && (
        <Button onClick={handleRetry} variant="outline" className="gap-2">
          <ClipboardList className="w-4 h-4" />
          Retry Quiz
        </Button>
      )}
    </motion.section>
  );
}
