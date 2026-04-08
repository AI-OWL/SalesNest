"use client";

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import type { QuizScreen } from "../screenFlowTypes";

type OptionItem = { text: string; correct?: boolean };

export interface MCQProps {
  screen: QuizScreen;
  /** Called when step is done. Pass false when user picked wrong (nav bar shows red). */
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
}

/**
 * MCQ — "Choose Tactic" multiple-choice block
 *
 * Matches the SalesNest v4 .question + .options + .opt HTML exactly:
 *   - Barlow Condensed uppercase question
 *   - Clipped option rows with lettered key badge (A/B/C/D)
 *   - Correct → cyan border + bg, wrong → red border + bg + shake
 *   - Off (unchosen) options fade to 0.3 opacity after a choice is made
 *   - onComplete() fires once correct answer is selected
 *
 * Design tokens (defined in :root / global CSS):
 *   --navy3, --navy4
 *   --red, --red-glow
 *   --cyan, --cyan-glow
 *   --white, --muted, --border, --border2, --mono
 *   font: 'Barlow Condensed', 'Share Tech Mono'
 */
export function MCQ({ screen, onComplete, onWrong }: MCQProps) {
  const { question, options: rawOptions, correctIndex = 0, feedbackRight, feedbackWrong } = screen.payload;

  const options = useMemo((): OptionItem[] => {
    if (!rawOptions?.length) return [];
    if (typeof rawOptions[0] === "string") {
      return (rawOptions as string[]).map((text, i) => ({
        text,
        correct: i === correctIndex,
      }));
    }
    return (rawOptions as OptionItem[]).map((opt) => ({
      text: opt.text,
      correct: opt.correct ?? false,
    }));
  }, [rawOptions, correctIndex]);

  const [chosen, setChosen] = useState<number | null>(null);
  /** When set, user picked wrong: we show feedback; they can Try again or Continue anyway. */
  const [wrongThenReveal, setWrongThenReveal] = useState<number | null>(null);

  const answeredCorrect = chosen !== null && options[chosen].correct;
  const answeredWrongReveal = wrongThenReveal !== null;

  function pick(idx: number) {
    if (answeredCorrect || answeredWrongReveal) return;

    if (options[idx].correct) {
      setChosen(idx);
      onComplete();
    } else {
      setChosen(idx);
      setWrongThenReveal(idx);
      onWrong?.();
    }
  }

  function tryAgain() {
    setChosen(null);
    setWrongThenReveal(null);
  }

  function continueAfterWrong() {
    onComplete(false);
  }

  const answered = answeredCorrect || answeredWrongReveal;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px 100px",
        maxWidth: 560,
        margin: "0 auto",
        width: "100%",
        gap: 20,
      }}
    >
      {/* Question — uppercase, bold, white, centered */}
      <h2
        style={{
          fontFamily: "var(--font-app)",
          fontWeight: 800,
          fontSize: "clamp(1.1rem, 3vw, 1.25rem)",
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: "hsl(var(--foreground))",
          textAlign: "center",
          marginBottom: 24,
          lineHeight: 1.2,
          maxWidth: 500,
        }}
      >
        {question}
      </h2>

      {/* Options — dark boxes, light cyan border, soft shadow */}
      <div
        style={{
          width: "100%",
          maxWidth: 520,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {options.map((opt: OptionItem, idx: number) => {
          const isChosen = chosen === idx;
          const isCorrectOption = Boolean(opt.correct);
          const isCorrect = Boolean(isChosen && isCorrectOption);
          const isWrong = Boolean(answeredWrongReveal && isChosen && !isCorrectOption);
          const isRevealedCorrect = Boolean(answeredWrongReveal && isCorrectOption);
          const isOff = Boolean(answered && !isCorrect && !isWrong && !isRevealedCorrect);

          return (
            <Option
              key={idx}
              letter={String.fromCharCode(65 + idx)}
              text={opt.text}
              isCorrect={isCorrect || isRevealedCorrect}
              isWrong={isWrong}
              isOff={isOff}
              disabled={answered}
              onClick={() => pick(idx)}
            />
          );
        })}
      </div>

      {answeredCorrect && feedbackRight && (
        <div
          style={{
            width: "100%",
            maxWidth: 520,
            marginTop: 8,
            padding: "14px 18px",
            borderRadius: 10,
            background: "hsl(var(--success) / 0.1)",
            border: "1px solid hsl(var(--success) / 0.35)",
            fontSize: "0.875rem",
            lineHeight: 1.55,
            color: "hsl(var(--success))",
            fontFamily: "var(--font-app)",
          }}
        >
          {feedbackRight}
        </div>
      )}

      {answeredWrongReveal && (
        <div style={{ width: "100%", maxWidth: 520, marginTop: 8, display: "flex", flexDirection: "column", gap: 12 }}>
          {feedbackWrong && (
            <div
              style={{
                padding: "14px 18px",
                borderRadius: 10,
                background: "hsl(var(--destructive) / 0.08)",
                border: "1px solid hsl(var(--destructive) / 0.25)",
                fontSize: "0.875rem",
                lineHeight: 1.55,
                color: "hsl(var(--destructive))",
                fontFamily: "var(--font-app)",
              }}
            >
              <strong style={{ display: "block", marginBottom: 4 }}>Why that&apos;s wrong</strong>
              {feedbackWrong}
            </div>
          )}
          {feedbackRight && (
            <div
              style={{
                padding: "14px 18px",
                borderRadius: 10,
                background: "hsl(var(--success) / 0.1)",
                border: "1px solid hsl(var(--success) / 0.35)",
                fontSize: "0.875rem",
                lineHeight: 1.55,
                color: "hsl(var(--success))",
                fontFamily: "var(--font-app)",
              }}
            >
              <strong style={{ display: "block", marginBottom: 4 }}>Why it&apos;s correct</strong>
              {feedbackRight}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.99 }}
              onClick={tryAgain}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid hsl(var(--hatch-flow-accent) / 0.45)",
                cursor: "pointer",
                fontFamily: "var(--font-app)",
                fontWeight: 700,
                fontSize: "0.875rem",
                background: "hsl(var(--hatch-flow-accent) / 0.1)",
                color: "hsl(var(--foreground))",
              }}
            >
              Try again
            </motion.button>
            <button
              type="button"
              onClick={continueAfterWrong}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid hsl(var(--border))",
                cursor: "pointer",
                fontFamily: "var(--font-app)",
                fontWeight: 600,
                fontSize: "0.82rem",
                background: "hsl(var(--muted) / 0.35)",
                color: "hsl(var(--muted-foreground))",
              }}
            >
              Continue anyway
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ── Single option row  ·  .opt ───────────────────────────────────────────────

interface OptionProps {
  letter: string;
  text: string;
  isCorrect: boolean;
  isWrong: boolean;
  isOff: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function Option({ letter, text, isCorrect, isWrong, isOff, disabled, onClick }: OptionProps) {
  const borderColor = isCorrect
    ? "hsl(var(--success) / 0.5)"
    : isWrong
    ? "hsl(var(--destructive) / 0.5)"
    : "hsl(var(--border))";

  const background = isCorrect
    ? "hsl(var(--success) / 0.08)"
    : isWrong
    ? "hsl(var(--destructive) / 0.06)"
    : "hsl(var(--card))";

  const textColor = "hsl(var(--foreground))";

  const keyBg = isCorrect
    ? "hsl(var(--success) / 0.2)"
    : isWrong
    ? "hsl(var(--destructive) / 0.2)"
    : "hsl(var(--muted))";

  const keyBorder = isCorrect
    ? "hsl(var(--success) / 0.5)"
    : isWrong
    ? "hsl(var(--destructive) / 0.5)"
    : "hsl(var(--border))";

  const keyColor = isCorrect ? "hsl(var(--success))" : isWrong ? "hsl(var(--destructive))" : "hsl(var(--foreground))";

  return (
    <motion.button
      onClick={onClick}
      animate={
        isWrong
          ? { x: [0, -5, 5, -5, 5, 0] }
          : isCorrect
          ? { scale: [1, 1.06, 1], x: 0 }
          : { x: 0, scale: 1 }
      }
      transition={
        isWrong ? { duration: 0.3 } : isCorrect ? { duration: 0.35, ease: "easeOut" } : undefined
      }
      style={{
        background,
        border: `1px solid ${borderColor}`,
        borderRadius: 12,
        boxShadow: "0 1px 3px hsl(var(--foreground) / 0.06)",
        padding: "14px 18px",
        cursor: disabled || isOff ? "default" : "pointer",
        fontSize: "0.9rem",
        color: textColor,
        display: "flex",
        alignItems: "center",
        gap: 14,
        textAlign: "left",
        width: "100%",
        transition: "border-color 0.12s, background 0.12s, box-shadow 0.12s",
        opacity: isOff ? 0.4 : 1,
        pointerEvents: disabled || isOff ? "none" : "auto",
        fontFamily: "var(--font-app)",
        outline: "none",
        fontWeight: 400,
      }}
      whileHover={
        !isCorrect && !isOff
          ? {
              borderColor: "hsl(var(--border-strong))",
              boxShadow: "0 2px 8px hsl(var(--foreground) / 0.08)",
            }
          : undefined
      }
    >
      <span
        style={{
          width: 32,
          height: 32,
          minWidth: 32,
          minHeight: 32,
          background: keyBg,
          border: `1px solid ${keyBorder}`,
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-app)",
          fontWeight: 700,
          fontSize: "0.9rem",
          flexShrink: 0,
          color: keyColor,
          transition: "background 0.12s, border-color 0.12s",
        }}
      >
        {letter}
      </span>

      <span style={{ lineHeight: 1.55, flex: 1 }}>{text}</span>
    </motion.button>
  );
}