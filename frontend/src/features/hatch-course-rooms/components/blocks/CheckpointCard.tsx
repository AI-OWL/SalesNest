"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, HelpCircle } from "lucide-react";
import type { CheckpointBlock, CheckpointQuestion } from "../../types";
import { cn } from "@/lib/utils";
interface CheckpointCardProps {
  block: CheckpointBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
} /** Quiz / knowledge check block — no timer. Glassmorphism + glowing outlines. */
export function CheckpointCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
}: CheckpointCardProps) {
  const questions = block.content.questions ?? [];
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  if (questions.length === 0) return null;
  const q: CheckpointQuestion = questions[qIdx];
  const isCorrect = selected === q.correctIndex;
  const isLast = qIdx === questions.length - 1;
  const handleSelect = (i: number) => {
    if (showFeedback) return;
    setSelected(i);
    setShowFeedback(true);
  };
  const handleNext = () => {
    if (isLast) onMarkComplete();
    else {
      setQIdx((i) => i + 1);
      setSelected(null);
      setShowFeedback(false);
    }
  };
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border w-full",
        "bg-card",
        "shadow-none",
      )}
    >
      {" "}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />{" "}
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        {" "}
        {/* Question: red icon + vertical line + question text */}{" "}
        <div className="flex items-start gap-4 mb-6">
          {" "}
          <div className="flex flex-col items-center shrink-0">
            {" "}
            <div
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center border-2",
                darkMode
                  ? "bg-primary/20 border-primary text-primary "
                  : "bg-primary/15 border-primary text-primary",
              )}
            >
              {" "}
              <HelpCircle className="w-5 h-5" />{" "}
            </div>{" "}
            {darkMode && (
              <div className="w-px flex-1 min-h-[24px] mt-2 bg-primary/60 " />
            )}{" "}
          </div>{" "}
          <div className="flex-1 min-w-0 pt-0.5">
            {" "}
            <p className="text-lg sm:text-xl font-bold text-foreground leading-snug">
              {" "}
              {q.scenario}{" "}
            </p>{" "}
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-3">
              {" "}
              Choose one{" "}
            </p>{" "}
          </div>{" "}
        </div>{" "}
        {/* Answer options — glassmorphism with glowing borders */}{" "}
        <div className="space-y-3">
          {" "}
          {q.options.map((opt, i) => {
            const isSel = selected === i;
            const isCorr = showFeedback && i === q.correctIndex;
            const isWrong = showFeedback && isSel && !isCorrect;
            return (
              <motion.button
                key={i}
                type="button"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => handleSelect(i)}
                disabled={showFeedback}
                className={cn(
                  "w-full text-left rounded-xl py-4 px-5 sm:py-5 sm:px-6 flex items-center gap-5 border-2 transition-all duration-300 backdrop-blur-sm",
                  !showFeedback &&
                    (darkMode
                      ? "bg-muted/20 border-border hover:border-primary/50 hover:bg-primary/10 cursor-pointer"
                      : "bg-transparent border-border/60 hover:border-primary/40 hover:bg-primary/[0.02] cursor-pointer"),
                  showFeedback &&
                    isWrong &&
                    (darkMode
                      ? "bg-destructive/25 border-destructive "
                      : "bg-destructive/15 border-destructive/60"),
                  showFeedback &&
                    isCorr &&
                    (darkMode
                      ? "bg-success/25 border-success "
                      : "bg-success/15 border-success/60"),
                  showFeedback &&
                    !isSel &&
                    !isCorr &&
                    (darkMode
                      ? "bg-muted/20 border-border opacity-70"
                      : "bg-muted/40 border-border opacity-70"),
                )}
              >
                {" "}
                <span
                  className={cn(
                    "w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-xl font-black shrink-0",
                    !showFeedback &&
                      (darkMode
                        ? "bg-muted/30 border border-border text-foreground"
                        : "bg-muted text-muted-foreground"),
                    showFeedback && isCorr && "bg-success text-primary-foreground",
                    showFeedback &&
                      isWrong &&
                      isSel &&
                      "bg-destructive text-destructive-foreground",
                    showFeedback &&
                      !isSel &&
                      !isCorr &&
                      "bg-muted/60 text-muted-foreground",
                  )}
                >
                  {" "}
                  {showFeedback && isCorr ? (
                    <CheckCircle2 className="w-6 h-6" />
                  ) : showFeedback && isWrong && isSel ? (
                    <XCircle className="w-6 h-6" />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}{" "}
                </span>{" "}
                <span className="text-base sm:text-lg text-foreground leading-snug font-medium flex-1 min-w-0">
                  {" "}
                  {opt}{" "}
                </span>{" "}
              </motion.button>
            );
          })}{" "}
        </div>{" "}
        <AnimatePresence>
          {" "}
          {showFeedback && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={cn(
                "mt-6 py-5 px-6 rounded-xl border-2 backdrop-blur-sm",
                isCorrect
                  ? darkMode
                    ? "bg-success/20 border-success "
                    : "bg-success/10 border-success/60"
                  : darkMode
                    ? "bg-destructive/20 border-destructive "
                    : "bg-destructive/10 border-destructive/60",
              )}
            >
              {" "}
              <p className="text-sm font-bold mb-2 text-foreground">
                {" "}
                {isCorrect ? (
                  <span className="text-success">Correct</span>
                ) : (
                  <span className="text-foreground">Not quite</span>
                )}{" "}
              </p>{" "}
              <p className="text-base text-foreground leading-relaxed mb-5">
                {" "}
                {isCorrect
                  ? (q.feedbackRight ?? "Well done.")
                  : (q.feedbackWrong ?? "Try again.")}{" "}
              </p>{" "}
              <button
                type="button"
                onClick={handleNext}
                className={cn(
                  "font-semibold text-base px-6 py-3 rounded-full transition-all",
                  darkMode
                    ? "bg-primary border-2 border-primary text-primary-foreground hover:opacity-95 "
                    : "bg-primary text-primary-foreground hover:opacity-90",
                )}
              >
                {" "}
                {isLast ? "Continue" : "Next question"}{" "}
              </button>{" "}
            </motion.div>
          )}{" "}
        </AnimatePresence>{" "}
      </div>{" "}
    </div>
  );
}
