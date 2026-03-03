"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, AlertCircle, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { QuickAnswerBlock } from "../../types";
const MAX_WORDS = 75; /** Renders text with **bold** segments as teal emphasis */
function withTealBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <span key={i} className="text-accent font-semibold">
        {p.slice(2, -2)}
      </span>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}
import type { PhaseFlowActions } from "../../phaseFlow";

interface QuickAnswerCardProps {
  block: QuickAnswerBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
  phaseFlowActions?: PhaseFlowActions;
}
export function QuickAnswerCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
  phaseFlowActions,
}: QuickAnswerCardProps) {
  const { scenario, placeholder, exampleGood, instruction } = block.content;
  const minLength = 15;
  const [answer, setAnswer] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const charCount = answer.length;
  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0;
  const isReady = charCount >= minLength;
  const handleSubmit = async () => {
    if (!isReady) return;
    phaseFlowActions?.setColdAttempt(answer);
    phaseFlowActions?.setColdScore(wordCount >= 20 ? 70 : wordCount >= 10 ? 50 : 30);
    setIsSubmitting(true);
    setTimeout(() => {
      setFeedback({
        type: "success",
        message:
          "Great response! You acknowledged the objection and asked a clarifying question instead of being defensive.",
      });
      setIsSubmitting(false);
    }, 2000);
  };
  const instructionText = instruction ?? scenario;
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
        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "text-2xl sm:text-3xl font-bold text-foreground mb-5 leading-[1.35]",
            "text-foreground",
          )}
        >
          {" "}
          {block.title}{" "}
        </motion.h2>{" "}
        {instructionText && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="text-base text-foreground/90 leading-loose mb-6"
          >
            {" "}
            {withTealBold(instructionText)}{" "}
          </motion.p>
        )}{" "}
        <div className="relative mb-6">
          {" "}
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={
              placeholder ??
              "e.g. We help [role] at [company size] solve [problem] so they can [outcome]..."
            }
            disabled={isSubmitting || feedback !== null}
            rows={4}
            className={cn(
              "w-full rounded-xl px-5 py-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 disabled:opacity-60 resize-y min-h-[120px]",
              darkMode
                ? "bg-muted/20 border-2 border-primary/40 placeholder:text-muted-foreground focus:border-primary focus:ring-primary/20"
                : "bg-background border-2 border-border focus:border-primary focus:ring-primary/20",
            )}
          />{" "}
          <div className="absolute bottom-3 right-3 flex items-center gap-2 text-xs">
            {" "}
            {isReady && !feedback && (
              <span className="flex items-center gap-1 text-primary font-semibold">
                {" "}
                <CheckCircle className="w-3.5 h-3.5" /> Ready{" "}
              </span>
            )}{" "}
            <span className="font-medium text-muted-foreground">
              {" "}
              {wordCount}/{MAX_WORDS} words{" "}
            </span>{" "}
          </div>{" "}
        </div>{" "}
        {!feedback && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            type="button"
            onClick={handleSubmit}
            disabled={!isReady || isSubmitting}
            className={cn(
              "w-full py-4 px-6 rounded-xl font-bold text-base flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed",
              darkMode
                ? "bg-primary text-primary-foreground hover:opacity-95 "
                : "bg-primary text-primary-foreground hover:opacity-90",
            )}
          >
            {" "}
            {isSubmitting ? (
              <>
                {" "}
                <Loader2 className="w-5 h-5 animate-spin" /> AI is
                evaluating...{" "}
              </>
            ) : (
              <>
                {" "}
                <Sparkles className="w-5 h-5" /> Submit for AI Feedback{" "}
              </>
            )}{" "}
          </motion.button>
        )}{" "}
      </div>{" "}
      <AnimatePresence>
        {" "}
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 px-6 sm:px-10 pb-8 space-y-6"
          >
            {" "}
            <div
              className={cn(
                "rounded-2xl p-6 border-2",
                feedback.type === "success"
                  ? "bg-success/10 border-success/40"
                  : "bg-destructive/10 border-destructive/40",
              )}
            >
              {" "}
              <div className="flex items-start gap-4">
                {" "}
                <div
                  className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
                    feedback.type === "success"
                      ? "bg-success"
                      : "bg-destructive",
                  )}
                >
                  {" "}
                  {feedback.type === "success" ? (
                    <CheckCircle className="w-6 h-6 text-primary-foreground" />
                  ) : (
                    <AlertCircle className="w-6 h-6 text-primary-foreground" />
                  )}{" "}
                </div>{" "}
                <div className="flex-1">
                  {" "}
                  <h3
                    className={cn(
                      "text-xl font-bold mb-2",
                      feedback.type === "success"
                        ? "text-success"
                        : "text-destructive",
                    )}
                  >
                    {" "}
                    {feedback.type === "success"
                      ? "Nice work!"
                      : "Keep practicing"}{" "}
                  </h3>{" "}
                  <p className="text-base leading-loose text-foreground">
                    {feedback.message}
                  </p>{" "}
                </div>{" "}
              </div>{" "}
            </div>{" "}
            {exampleGood && (
              <div className="rounded-2xl p-6 bg-accent/10 border border-accent/30">
                {" "}
                <div className="flex items-center gap-2 mb-3">
                  {" "}
                  <Sparkles className="w-4 h-4 text-accent" />{" "}
                  <span className="text-xs font-semibold text-accent uppercase tracking-wide">
                    Example of a strong response
                  </span>{" "}
                </div>{" "}
                <p className="text-base leading-loose text-foreground italic">
                  &ldquo;{exampleGood}&rdquo;
                </p>{" "}
              </div>
            )}{" "}
            {!isCompleted && (
              <button
                type="button"
                onClick={onMarkComplete}
                className={cn(
                  "w-full py-3.5 px-6 rounded-xl font-semibold text-base transition-all",
                  darkMode
                    ? "bg-primary border-2 border-primary text-primary-foreground hover:bg-primary/90 hover:border-primary/90 "
                    : "bg-success text-success-foreground hover:opacity-90",
                )}
              >
                {" "}
                Continue to next challenge{" "}
              </button>
            )}{" "}
          </motion.div>
        )}{" "}
      </AnimatePresence>{" "}
    </div>
  );
}
