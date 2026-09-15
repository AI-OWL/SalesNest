"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radio } from "lucide-react";
import type { PersonalityJukeboxScreen } from "../screenFlowTypes";

const f = "var(--font-app)";

const THEME = {
  color: "var(--blue)",
  border: "var(--bb)",
  bg: "var(--bt)",
  glow: "color-mix(in oklab, var(--blue) 24%, transparent)",
  shadow: "0 4px 20px color-mix(in oklab, var(--blue) 28%, transparent)",
  hoverGlow: "0 0 20px color-mix(in oklab, var(--blue) 30%, transparent)",
} as const;

const CORRECT_THEME = {
  color: "var(--g)",
  border: "var(--gb)",
  bg: "var(--gt)",
  glow: "color-mix(in oklab, var(--g) 24%, transparent)",
} as const;

const WRONG_THEME = {
  color: "var(--r)",
  border: "color-mix(in oklab, var(--r) 36%, var(--line2))",
  bg: "var(--rt)",
  glow: "color-mix(in oklab, var(--r) 22%, transparent)",
} as const;

const PERSONALITY_META: Record<string, { label: string; tagline: string }> = {
  driver: { label: "Driver", tagline: "Speed. Outcomes. No fluff." },
  expressive: { label: "Expressive", tagline: "Energy. Story. Inspire." },
  analytical: { label: "Analytical", tagline: "Proof. Precision. Logic." },
  amiable: { label: "Amiable", tagline: "Warmth. Safety. Trust." },
};

type ViewPhase = "brief" | "live";

function metaFor(type: string) {
  const key = type.toLowerCase();
  return PERSONALITY_META[key] ?? PERSONALITY_META.driver!;
}

function RoundProgress({
  roundIndex,
  total,
  score,
  revealed,
}: {
  roundIndex: number;
  total: number;
  score: number;
  revealed: boolean;
}) {
  const pct = total > 0 ? ((roundIndex + (revealed ? 1 : 0)) / total) * 100 : 0;

  return (
    <div
      style={{
        padding: "10px 16px",
        borderRadius: 12,
        background: "var(--s2)",
        border: "1px solid var(--line2)",
        marginBottom: 14,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
          gap: 12,
        }}
      >
        <span
          style={{
            fontFamily: f,
            fontSize: "0.7rem",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "hsl(var(--muted-foreground))",
          }}
        >
          Round progress
        </span>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 700, color: THEME.color }}>
            {roundIndex + 1} / {total}
          </span>
          <span style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 600, color: "hsl(var(--muted-foreground))" }}>
            Score {score}
          </span>
        </div>
      </div>
      <div style={{ height: 5, borderRadius: 99, background: "var(--line2)", overflow: "hidden" }}>
        <motion.div
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 140, damping: 20 }}
          style={{ height: "100%", borderRadius: 99, background: THEME.color }}
        />
      </div>
    </div>
  );
}

function Equalizer({ active, accent, bars = 9 }: { active: boolean; accent: string; bars?: number }) {
  const heights = [10, 22, 14, 28, 18, 24, 12, 26, 16];
  const idle = "hsl(var(--muted-foreground) / 0.22)";
  return (
    <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 28 }}>
      {Array.from({ length: bars }, (_, i) => {
        const h = heights[i % heights.length] ?? 12;
        return (
          <motion.div
            key={i}
            animate={
              active
                ? { height: [h * 0.3, h, h * 0.5, h * 0.82, h * 0.4, h * 0.9] }
                : { height: 3 }
            }
            transition={{ repeat: active ? Infinity : 0, duration: 0.32 + i * 0.038, ease: "easeInOut" }}
            style={{
              width: 4,
              borderRadius: 2,
              flexShrink: 0,
              background: active ? accent : idle,
            }}
          />
        );
      })}
    </div>
  );
}

export interface ActivityPersonalityJukeboxProps {
  screen: PersonalityJukeboxScreen;
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  variant?: "learner" | "admin";
}

export function ActivityPersonalityJukebox({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  variant = "learner",
}: ActivityPersonalityJukeboxProps) {
  const rounds = useMemo(
    () => (screen.payload?.rounds ?? []) as NonNullable<PersonalityJukeboxScreen["payload"]["rounds"]>,
    [screen.payload?.rounds],
  );

  const [viewPhase, setViewPhase] = useState<ViewPhase>(variant === "admin" ? "live" : "brief");
  const [roundIndex, setRoundIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [showEnd, setShowEnd] = useState(false);
  const endNotifiedRef = useRef(false);

  const howItWorks = [
    { title: "Read the buyer cue", detail: "Notice tone, pace, and what they ask for." },
    { title: "Pick a style", detail: "Choose the selling approach that matches their energy." },
    { title: "Learn from feedback", detail: "See why that style fits — then move to the next round." },
  ];

  useEffect(() => {
    if (!showEnd) {
      endNotifiedRef.current = false;
      return;
    }
    if (endNotifiedRef.current) return;
    endNotifiedRef.current = true;
    const need = Math.max(1, Math.ceil(rounds.length * 0.66));
    onComplete(score >= need);
  }, [showEnd, score, rounds.length, onComplete]);

  if (rounds.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: f, color: "hsl(var(--muted-foreground))" }}>No rounds configured.</p>
      </div>
    );
  }

  const r = rounds[roundIndex]!;
  const isLast = roundIndex >= rounds.length - 1;

  function startActivity() {
    setViewPhase("live");
    setRoundIndex(0);
    setSelectedId(null);
    setLocked(false);
    setRevealed(false);
    setScore(0);
    setShowEnd(false);
  }

  function lockIn() {
    if (!selectedId || locked) return;
    setLocked(true);
    setRevealed(true);
    if (selectedId === r.correctTrackId) {
      setScore((s) => s + 1);
      onCorrect?.();
    } else {
      onWrong?.();
    }
  }

  function nextRound() {
    if (isLast) {
      setShowEnd(true);
      return;
    }
    setRoundIndex((i) => i + 1);
    setSelectedId(null);
    setLocked(false);
    setRevealed(false);
  }

  if (viewPhase === "brief") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          flex: 1,
          padding: "28px 20px 100px",
          maxWidth: 520,
          margin: "0 auto",
          width: "100%",
        }}
      >
        <div
          style={{
            padding: "24px 22px",
            borderRadius: 16,
            background: "var(--s1)",
            marginBottom: 16,
            boxShadow: "0 16px 40px hsl(var(--foreground)/0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 18 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: THEME.bg,
                border: `1px solid ${THEME.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Radio size={20} style={{ color: THEME.color }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p
                style={{
                  margin: "0 0 6px",
                  fontFamily: f,
                  fontSize: "0.58rem",
                  fontWeight: 800,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: THEME.color,
                }}
              >
                Buyer style training
              </p>
              <h2
                style={{
                  margin: 0,
                  fontFamily: f,
                  fontWeight: 800,
                  fontSize: "1.35rem",
                  lineHeight: 1.25,
                  color: "hsl(var(--foreground))",
                }}
              >
                Personality Jukebox
              </h2>
            </div>
          </div>

          <div
            style={{
              padding: "14px 16px",
              borderRadius: 12,
              background: "var(--s2)",
              border: "1px solid var(--line2)",
              marginBottom: 20,
            }}
          >
            <p
              style={{
                margin: "0 0 8px",
                fontFamily: f,
                fontSize: "0.94rem",
                fontWeight: 600,
                color: "hsl(var(--foreground))",
                lineHeight: 1.55,
              }}
            >
              Hear how the buyer talks, then pick the selling style that matches their energy.
            </p>
            <p
              style={{
                margin: 0,
                fontFamily: f,
                fontSize: "0.86rem",
                color: "hsl(var(--muted-foreground))",
                lineHeight: 1.6,
              }}
            >
              Each round gives you a quote and four style options — listen for tempo, not just words.
            </p>
          </div>

          <div
            style={{
              fontFamily: f,
              fontSize: "0.65rem",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "hsl(var(--muted-foreground))",
              marginBottom: 10,
              fontWeight: 700,
            }}
          >
            Your task
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {howItWorks.map((step, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "12px 14px",
                  borderRadius: 10,
                  background: "var(--s1)",
                  border: "1px solid var(--line2)",
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: THEME.bg,
                    border: `1px solid ${THEME.border}`,
                    color: THEME.color,
                    fontFamily: f,
                    fontSize: "0.68rem",
                    fontWeight: 800,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    marginTop: 1,
                  }}
                >
                  {i + 1}
                </span>
                <div>
                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.88rem",
                      fontWeight: 700,
                      color: "hsl(var(--foreground))",
                      lineHeight: 1.4,
                      marginBottom: 2,
                    }}
                  >
                    {step.title}
                  </div>
                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.82rem",
                      color: "hsl(var(--muted-foreground))",
                      lineHeight: 1.5,
                    }}
                  >
                    {step.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          onClick={startActivity}
          style={{
            width: "100%",
            padding: "16px",
            borderRadius: 12,
            border: "none",
            cursor: "pointer",
            fontFamily: f,
            fontWeight: 700,
            fontSize: "0.9rem",
            background: THEME.color,
            color: "white",
            boxShadow: THEME.shadow,
          }}
        >
          Start rounds
        </motion.button>
      </motion.div>
    );
  }

  if (showEnd) {
    const pct = Math.round((score / rounds.length) * 100);
    const passed = score >= Math.max(1, Math.ceil(rounds.length * 0.66));
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 20px 100px",
          width: "100%",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 420,
            borderRadius: 20,
            background: passed ? THEME.bg : "var(--s1)",
            padding: "36px 28px",
            textAlign: "center",
            boxShadow: "0 16px 56px hsl(var(--foreground)/0.08)",
          }}
        >
          <div style={{ position: "relative", width: 96, height: 96, margin: "0 auto 20px" }}>
            <svg width="96" height="96" viewBox="0 0 96 96" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="48" cy="48" r="42" fill="none" stroke="var(--line2)" strokeWidth="5" />
              <motion.circle
                cx="48"
                cy="48"
                r="42"
                fill="none"
                stroke={THEME.color}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 42}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - pct / 100) }}
                transition={{ duration: 1.2, ease: "easeOut", delay: 0.2 }}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span style={{ fontFamily: f, fontWeight: 900, fontSize: "1.6rem", color: "hsl(var(--foreground))", lineHeight: 1 }}>
                {score}/{rounds.length}
              </span>
              <span style={{ fontFamily: f, fontSize: "0.6rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>
                correct
              </span>
            </div>
          </div>
          <div style={{ fontFamily: f, fontWeight: 800, fontSize: "1.25rem", color: "hsl(var(--foreground))", marginBottom: 10 }}>
            {score === rounds.length ? "Perfect read" : passed ? "Strong instincts" : "Keep practicing"}
          </div>
          <p style={{ fontFamily: f, fontSize: "0.86rem", lineHeight: 1.65, color: "hsl(var(--muted-foreground))", margin: "0 0 12px" }}>
            {score === rounds.length
              ? "You matched every buyer style. Keep listening for tempo and intent."
              : "Replay rounds and notice whether they want proof, pace, story, or safety."}
          </p>
          <p style={{ fontFamily: f, fontSize: "0.75rem", color: "hsl(var(--muted-foreground))", margin: 0 }}>
            Tap <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to proceed.
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "24px 16px 100px",
        width: "100%",
        overflowY: "auto",
      }}
    >
      <div style={{ width: "100%", maxWidth: 580 }}>
        <RoundProgress roundIndex={roundIndex} total={rounds.length} score={score} revealed={revealed} />

        <motion.div
          key={roundIndex}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            borderRadius: 14,
            background: "var(--s2)",
            border: "1px solid var(--line2)",
            padding: "16px 18px",
            marginBottom: 18,
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 12,
              bottom: 12,
              width: 3,
              borderRadius: "0 3px 3px 0",
              background: THEME.color,
            }}
          />
          <div
            style={{
              fontFamily: f,
              fontSize: "0.62rem",
              letterSpacing: "0.12em",
              color: THEME.color,
              fontWeight: 700,
              marginBottom: 8,
              paddingLeft: 12,
              textTransform: "uppercase",
            }}
          >
            Buyer cue
          </div>
          <p
            style={{
              margin: 0,
              fontFamily: f,
              fontSize: "0.96rem",
              lineHeight: 1.58,
              color: "hsl(var(--foreground))",
              fontWeight: 600,
              paddingLeft: 12,
              fontStyle: "italic",
            }}
          >
            {r.scenario}
          </p>
        </motion.div>

        <div
          style={{
            fontFamily: f,
            fontSize: "0.65rem",
            letterSpacing: "0.1em",
            color: "hsl(var(--muted-foreground))",
            fontWeight: 700,
            marginBottom: 12,
            textTransform: "uppercase",
          }}
        >
          Pick the matching style
        </div>

        <div className="jukebox-track-grid" style={{ display: "grid", gap: 10, marginBottom: 16 }}>
          {r.tracks.map((t) => {
            const meta = metaFor(t.personalityType);
            const sel = selectedId === t.id;
            const isCorrect = revealed && t.id === r.correctTrackId;
            const isWrong = revealed && sel && t.id !== r.correctTrackId;
            const dimmed = revealed && t.id !== r.correctTrackId && !sel;
            const isActive = sel || isCorrect || isWrong;
            const accent = isWrong ? WRONG_THEME.color : isCorrect ? CORRECT_THEME.color : THEME.color;

            return (
              <motion.button
                key={t.id}
                type="button"
                disabled={locked}
                onClick={() => !locked && setSelectedId((cur) => (cur === t.id ? null : t.id))}
                animate={{ opacity: dimmed ? 0.35 : 1, scale: isCorrect ? 1.015 : 1 }}
                whileTap={{ scale: locked ? 1 : 0.98 }}
                style={{
                  textAlign: "left",
                  padding: 0,
                  overflow: "hidden",
                  borderRadius: 14,
                  border: isWrong
                    ? `1.5px solid ${WRONG_THEME.border}`
                    : isCorrect
                      ? `1.5px solid ${CORRECT_THEME.border}`
                      : sel
                        ? `1.5px solid ${THEME.border}`
                        : "1px solid var(--line2)",
                  background: isWrong
                    ? WRONG_THEME.bg
                    : isCorrect
                      ? CORRECT_THEME.bg
                      : sel
                        ? THEME.bg
                        : "var(--s1)",
                  cursor: locked ? "default" : "pointer",
                  outline: "none",
                  boxShadow: sel && !revealed ? THEME.hoverGlow : "none",
                  transition: "border-color 0.2s, background 0.2s, box-shadow 0.2s",
                }}
              >
                <div
                  style={{
                    height: 3,
                    background: isWrong || sel || isCorrect ? accent : "transparent",
                  }}
                />
                <div style={{ padding: "12px 14px 14px" }}>
                  <div style={{ marginBottom: 8 }}>
                    <div style={{ fontFamily: f, fontWeight: 800, fontSize: "0.9rem", color: "hsl(var(--foreground))", lineHeight: 1.25 }}>
                      {t.name}
                    </div>
                    <div
                      style={{
                        display: "inline-flex",
                        marginTop: 5,
                        padding: "3px 8px",
                        borderRadius: 99,
                        background: isWrong ? WRONG_THEME.bg : isCorrect ? CORRECT_THEME.bg : THEME.bg,
                        border: `1px solid ${isWrong ? WRONG_THEME.border : isCorrect ? CORRECT_THEME.border : THEME.border}`,
                        fontFamily: f,
                        fontSize: "0.58rem",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        color: isWrong ? WRONG_THEME.color : isCorrect ? CORRECT_THEME.color : THEME.color,
                        textTransform: "uppercase",
                      }}
                    >
                      {meta.label}
                    </div>
                  </div>
                  <p style={{ fontFamily: f, fontSize: "0.8rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.5, margin: "0 0 10px" }}>
                    {t.vibe}
                  </p>
                  <Equalizer active={isActive} accent={accent} />
                </div>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence>
          {selectedId && !locked && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              whileHover={{ y: -2 }}
              onClick={lockIn}
              style={{
                width: "100%",
                padding: "14px",
                borderRadius: 12,
                border: "none",
                cursor: "pointer",
                fontFamily: f,
                fontWeight: 700,
                fontSize: "0.9rem",
                background: THEME.color,
                color: "white",
                boxShadow: THEME.shadow,
              }}
            >
              Confirm selection
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {revealed && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              style={{
                marginTop: 14,
                padding: "16px 18px",
                borderRadius: 14,
                border: `1px solid ${selectedId === r.correctTrackId ? CORRECT_THEME.border : WRONG_THEME.border}`,
                background: selectedId === r.correctTrackId ? CORRECT_THEME.bg : WRONG_THEME.bg,
              }}
            >
              <div
                style={{
                  fontFamily: f,
                  fontSize: "0.65rem",
                  letterSpacing: "0.1em",
                  fontWeight: 800,
                  color: selectedId === r.correctTrackId ? CORRECT_THEME.color : WRONG_THEME.color,
                  textTransform: "uppercase",
                  marginBottom: 10,
                }}
              >
                {selectedId === r.correctTrackId ? "Correct read" : "Not quite"}
              </div>
              <p style={{ margin: "0 0 14px", fontFamily: f, fontSize: "0.88rem", lineHeight: 1.58, color: "hsl(var(--foreground)/0.92)" }}>
                {r.feedback}
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  type="button"
                  onClick={nextRound}
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: 10,
                    border: "none",
                    cursor: "pointer",
                    fontFamily: f,
                    fontWeight: 700,
                    fontSize: "0.85rem",
                    background: THEME.color,
                    color: "white",
                  }}
                >
                  {isLast ? "See final score" : "Next round"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <style jsx global>{`
        .jukebox-track-grid {
          grid-template-columns: 1fr;
        }
        @media (min-width: 540px) {
          .jukebox-track-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
      `}</style>
    </motion.div>
  );
}
