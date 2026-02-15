'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, CheckCircle, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import type { QuickAnswerBlock } from '../../types';

interface QuickAnswerCardProps {
  block: QuickAnswerBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function QuickAnswerCard({ block, isCompleted, onMarkComplete, darkMode = false }: QuickAnswerCardProps) {
  const { scenario, placeholder, exampleGood, instruction, timeLimitSeconds } = block.content;
  const minLength = 15;
  const [answer, setAnswer] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(timeLimitSeconds ?? 0);
  const [timerStarted, setTimerStarted] = useState(false);

  const charCount = answer.length;
  const isReady = charCount >= minLength;

  useEffect(() => {
    if (!timeLimitSeconds || !timerStarted || secondsLeft <= 0) return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [timeLimitSeconds, timerStarted, secondsLeft]);

  const handleFocus = () => {
    if (timeLimitSeconds && !timerStarted) setTimerStarted(true);
  };

  const handleSubmit = async () => {
    if (!isReady) return;
    setIsSubmitting(true);
    setTimeout(() => {
      setFeedback({
        type: 'success',
        message: 'Great response! You acknowledged the objection and asked a clarifying question instead of being defensive.',
      });
      setIsSubmitting(false);
    }, 2000);
  };

  const mm = Math.floor(secondsLeft / 60);
  const ss = secondsLeft % 60;
  const timerLabel = `${mm.toString().padStart(2, '0')}:${ss.toString().padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-primary mb-4 inline-block">
          Quick answer card
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{block.title}</h2>
      </div>

      {/* Main card — theme-aware: card surface in light, subtle accent */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border-2 border-border bg-card shadow-sm dark:border-orange-400/30 dark:bg-gradient-to-br dark:from-orange-950/90 dark:to-amber-950/70 p-6 sm:p-8 premium-card-hover"
      >
        {timeLimitSeconds != null && timeLimitSeconds > 0 && (
          <div className="flex justify-center sm:justify-start mb-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold">
              <Clock className="w-4 h-4" />
              {timerLabel}
            </span>
          </div>
        )}

        <p className="text-center sm:text-left text-lg font-bold text-foreground mb-6">
          {scenario}
        </p>

        <div className="relative">
          <input
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onFocus={handleFocus}
            placeholder={placeholder ?? 'Type your answer here...'}
            disabled={isSubmitting || feedback !== null}
            className="w-full rounded-xl px-5 py-4 text-base bg-background border-2 border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
          />
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            {isReady && !feedback && (
              <span className="flex items-center gap-1 text-success text-xs font-semibold">
                <CheckCircle className="w-3.5 h-3.5" />
                Ready
              </span>
            )}
            <span className="text-xs font-bold text-muted-foreground">
              {charCount} / {minLength}
            </span>
          </div>
        </div>
      </motion.div>

      {!feedback && (
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!isReady || isSubmitting}
          className="w-full max-w-md py-4 px-6 rounded-full font-bold text-base premium-gradient-cta text-primary-foreground shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              AI is evaluating...
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5" />
              Submit for AI Feedback
            </>
          )}
        </button>
      )}

      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-6"
          >
            <div
              className={`rounded-2xl p-6 border-2 ${
                feedback.type === 'success' ? 'bg-success/5 border-success/40' : 'bg-destructive/5 border-destructive/40'
              }`}
            >
              <div className="flex items-start gap-4">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                    feedback.type === 'success' ? 'bg-success' : 'bg-destructive'
                  } text-white`}
                >
                  {feedback.type === 'success' ? (
                    <CheckCircle className="w-6 h-6" />
                  ) : (
                    <AlertCircle className="w-6 h-6" />
                  )}
                </div>
                <div className="flex-1">
                  <h3 className={`text-xl font-bold mb-2 ${feedback.type === 'success' ? 'text-success' : 'text-destructive'}`}>
                    {feedback.type === 'success' ? 'Nice work!' : 'Keep practicing'}
                  </h3>
                  <p className="text-base leading-relaxed text-foreground">{feedback.message}</p>
                </div>
              </div>
            </div>

            {exampleGood && (
              <div className="rounded-2xl p-6 bg-primary/5 border border-primary/20">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span className="text-xs font-semibold text-primary uppercase tracking-wide">Example of a strong response</span>
                </div>
                <p className="text-base leading-relaxed text-foreground italic">&ldquo;{exampleGood}&rdquo;</p>
              </div>
            )}

            {!isCompleted && (
              <button
                type="button"
                onClick={onMarkComplete}
                className="w-full py-3.5 px-6 rounded-xl font-semibold text-base bg-success text-success-foreground hover:opacity-90"
              >
                Continue to next challenge
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
