"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { PersonalityJukeboxScreen } from "../screenFlowTypes";
import { mockPersonalityJukeboxPayload } from "../screenFlowMockData";

const f = "var(--font-app)";

const PERSONALITY_THEME: Record<
  string,
  { accentVar: string; label: string; tagline: string }
> = {
  driver: {
    accentVar: "--sf-juke-driver",
    label: "Driver",
    tagline: "Speed. Outcomes. No fluff.",
  },
  expressive: {
    accentVar: "--sf-juke-expressive",
    label: "Expressive",
    tagline: "Energy. Story. Inspire.",
  },
  analytical: {
    accentVar: "--sf-juke-analytical",
    label: "Analytical",
    tagline: "Proof. Precision. Logic.",
  },
  amiable: {
    accentVar: "--sf-juke-amiable",
    label: "Amiable",
    tagline: "Warmth. Safety. Trust.",
  },
};

function themeFor(type: string) {
  const key = type.toLowerCase();
  return PERSONALITY_THEME[key] ?? PERSONALITY_THEME.driver!;
}

function accentStyles(accentVar: string) {
  const a = `hsl(var(${accentVar}))`;
  return {
    accent: a,
    accentDim: `hsl(var(${accentVar}) / 0.14)`,
    accentGlow: `hsl(var(${accentVar}) / 0.38)`,
    accentBorder: `hsl(var(${accentVar}) / 0.45)`,
  };
}

/** After reveal: correct = theme success green, wrong pick = destructive red */
const REVEAL = {
  ok: {
    stroke: "hsl(var(--success))",
    fillDim: "hsl(var(--success) / 0.14)",
    fillSoft: "hsl(var(--success) / 0.1)",
    glow: "hsl(var(--success) / 0.42)",
    border: "hsl(var(--success) / 0.55)",
  },
  bad: {
    stroke: "hsl(var(--destructive))",
    fillDim: "hsl(var(--destructive) / 0.14)",
    fillSoft: "hsl(var(--destructive) / 0.1)",
    glow: "hsl(var(--destructive) / 0.45)",
    border: "hsl(var(--destructive) / 0.72)",
  },
} as const;

function Equalizer({
  active,
  accent,
  bars = 9,
}: {
  active: boolean;
  accent: string;
  bars?: number;
}) {
  const heights = [10, 22, 14, 28, 18, 24, 12, 26, 16];
  const idle = "hsl(var(--muted-foreground) / 0.22)";
  return (
    <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 32 }}>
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
              boxShadow: active ? `0 0 8px ${accent}66` : "none",
            }}
          />
        );
      })}
    </div>
  );
}

function VinylRecord({ accent, spinning }: { accent: string; spinning: boolean }) {
  const rim = "hsl(var(--border))";
  const groove = "hsl(var(--muted-foreground) / 0.12)";
  const labelBg = accent;
  return (
    <motion.div
      animate={{ rotate: spinning ? 360 : 0 }}
      transition={{ duration: 2.5, repeat: spinning ? Infinity : 0, ease: "linear" }}
      style={{ width: 44, height: 44, flexShrink: 0 }}
    >
      <svg viewBox="0 0 44 44" width="44" height="44">
        <circle cx="22" cy="22" r="21" fill="hsl(var(--card))" stroke={rim} strokeWidth="1" />
        <circle cx="22" cy="22" r="17" fill="transparent" stroke={groove} strokeWidth="2" />
        <circle cx="22" cy="22" r="13" fill="transparent" stroke={groove} strokeWidth="1.5" />
        <circle cx="22" cy="22" r="9" fill="transparent" stroke={groove} strokeWidth="1.2" />
        <circle cx="22" cy="22" r="5" fill={labelBg} opacity={0.92} />
        <circle cx="22" cy="22" r="2" fill="hsl(var(--background))" />
      </svg>
    </motion.div>
  );
}

export interface ActivityPersonalityJukeboxProps {
  screen: PersonalityJukeboxScreen;
  onComplete: (passed?: boolean) => void;
}

export function ActivityPersonalityJukebox({ screen, onComplete }: ActivityPersonalityJukeboxProps) {
  const rounds = useMemo(
    () =>
      (screen.payload?.rounds?.length ? screen.payload.rounds : mockPersonalityJukeboxPayload.rounds) as NonNullable<
        PersonalityJukeboxScreen["payload"]["rounds"]
      >,
    [screen.payload?.rounds],
  );

  const [roundIndex, setRoundIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [showEnd, setShowEnd] = useState(false);
  const endNotifiedRef = useRef(false);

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

  const r = rounds[roundIndex]!;
  const isLast = roundIndex >= rounds.length - 1;
  const roundWrong = revealed && selectedId !== r.correctTrackId;

  function lockIn() {
    if (!selectedId || locked) return;
    setLocked(true);
    setRevealed(true);
    if (selectedId === r.correctTrackId) setScore((s) => s + 1);
  }

  function retryRound() {
    setLocked(false);
    setRevealed(false);
    setSelectedId(null);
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

  if (showEnd) {
    const pct = Math.round((score / rounds.length) * 100);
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
            border: "1px solid hsl(var(--hatch-flow-border) / 0.35)",
            background: "hsl(var(--card))",
            padding: "36px 28px",
            textAlign: "center",
            boxShadow: "0 16px 56px hsl(var(--foreground) / 0.08)",
          }}
        >
          <div style={{ position: "relative", width: 96, height: 96, margin: "0 auto 20px" }}>
            <svg width="96" height="96" viewBox="0 0 96 96" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="48" cy="48" r="42" fill="none" stroke="hsl(var(--muted) / 0.35)" strokeWidth="5" />
              <motion.circle
                cx="48"
                cy="48"
                r="42"
                fill="none"
                stroke="hsl(var(--hatch-flow-accent))"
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
              <span
                style={{
                  fontFamily: f,
                  fontWeight: 900,
                  fontSize: "1.6rem",
                  color: "hsl(var(--foreground))",
                  lineHeight: 1,
                }}
              >
                {score}/{rounds.length}
              </span>
              <span
                style={{
                  fontFamily: f,
                  fontSize: "0.6rem",
                  color: "hsl(var(--muted-foreground))",
                  marginTop: 2,
                }}
              >
                tracks
              </span>
            </div>
          </div>
          <div
            style={{
              fontFamily: f,
              fontWeight: 800,
              fontSize: "1.25rem",
              color: "hsl(var(--foreground))",
              marginBottom: 10,
            }}
          >
            {score === rounds.length
              ? "Perfect ear"
              : score >= rounds.length * 0.66
                ? "Sharp instincts"
                : "Keep listening"}
          </div>
          <p
            style={{
              fontFamily: f,
              fontSize: "0.86rem",
              lineHeight: 1.65,
              color: "hsl(var(--muted-foreground))",
              margin: "0 0 12px",
            }}
          >
            {score === rounds.length
              ? "You matched every vibe — keep listening for tempo, not just words."
              : "Replay and notice whether they want proof, pace, story, or safety."}
          </p>
          <p style={{ fontFamily: f, fontSize: "0.75rem", color: "hsl(var(--muted-foreground))", margin: 0 }}>
            Use <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> in the bar below to move on.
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
        padding: "18px 16px 100px",
        width: "100%",
        overflowY: "auto",
      }}
    >
      <div style={{ width: "100%", maxWidth: 560 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div
            style={{
              fontFamily: f,
              fontSize: "0.58rem",
              letterSpacing: "0.14em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
            }}
          >
            Personality Jukebox
          </div>
          <div style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 700, color: "hsl(var(--hatch-flow-accent))" }}>
            Round {roundIndex + 1} / {rounds.length}
          </div>
        </div>

        <div
          style={{
            height: 4,
            borderRadius: 99,
            background: "hsl(var(--muted) / 0.45)",
            overflow: "hidden",
            marginBottom: 18,
          }}
        >
          <motion.div
            initial={false}
            animate={{ width: `${((roundIndex + (revealed ? 1 : 0)) / rounds.length) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            style={{
              height: "100%",
              borderRadius: 99,
              background: "linear-gradient(90deg, hsl(var(--hatch-flow-accent)), hsl(var(--hatch-flow-highlight)))",
            }}
          />
        </div>

        <motion.div
          key={roundIndex}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            borderRadius: 16,
            border: "1px solid hsl(var(--hatch-flow-border) / 0.35)",
            background: "linear-gradient(135deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.2) 100%)",
            padding: "16px 18px",
            marginBottom: 20,
            boxShadow: "0 6px 24px hsl(var(--foreground) / 0.05)",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 10,
              bottom: 10,
              width: 3,
              borderRadius: "0 3px 3px 0",
              background: "linear-gradient(180deg, hsl(var(--hatch-flow-accent)), hsl(var(--hatch-flow-highlight) / 0.5))",
            }}
          />
          <div
            style={{
              fontFamily: f,
              fontSize: "0.52rem",
              letterSpacing: "0.14em",
              color: "hsl(var(--hatch-flow-accent))",
              fontWeight: 800,
              marginBottom: 8,
              paddingLeft: 10,
              textTransform: "uppercase",
            }}
          >
            Prospect cue
          </div>
          <p
            style={{
              margin: 0,
              fontFamily: f,
              fontSize: "0.96rem",
              lineHeight: 1.58,
              color: "hsl(var(--foreground))",
              fontWeight: 600,
              paddingLeft: 10,
            }}
          >
            {r.scenario}
          </p>
        </motion.div>

        <div
          style={{
            fontFamily: f,
            fontSize: "0.58rem",
            letterSpacing: "0.12em",
            color: "hsl(var(--muted-foreground))",
            fontWeight: 800,
            marginBottom: 12,
            textTransform: "uppercase",
          }}
        >
          Which style matches this buyer?
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
          {r.tracks.map((t) => {
            const meta = themeFor(t.personalityType);
            const { accent, accentDim, accentGlow, accentBorder } = accentStyles(meta.accentVar);
            const sel = selectedId === t.id;
            const isCorrect = revealed && t.id === r.correctTrackId;
            const isWrong = revealed && sel && t.id !== r.correctTrackId;
            const dimmed = revealed && t.id !== r.correctTrackId && !sel;
            const isActive = sel || isCorrect || isWrong;

            const vinylAccent = isCorrect ? REVEAL.ok.stroke : isWrong ? REVEAL.bad.stroke : accent;
            const eqAccent = vinylAccent;

            const pillBg = isCorrect ? REVEAL.ok.fillDim : isWrong ? REVEAL.bad.fillDim : accentDim;
            const pillBorder = isCorrect ? REVEAL.ok.border : isWrong ? REVEAL.bad.border : accentBorder;
            const pillColor = isCorrect ? REVEAL.ok.stroke : isWrong ? REVEAL.bad.stroke : accent;

            return (
              <motion.button
                key={t.id}
                type="button"
                disabled={locked}
                onClick={() => !locked && setSelectedId((cur) => (cur === t.id ? null : t.id))}
                animate={{
                  opacity: dimmed ? 0.22 : 1,
                  scale: isCorrect ? 1.02 : isWrong ? 1.01 : 1,
                }}
                whileTap={{ scale: locked ? 1 : 0.97 }}
                style={{
                  textAlign: "left",
                  padding: 0,
                  overflow: "hidden",
                  borderRadius: 16,
                  border: isCorrect
                    ? `2px solid ${REVEAL.ok.border}`
                    : isWrong
                      ? `2px solid ${REVEAL.bad.border}`
                      : sel
                        ? `2px solid ${accentBorder}`
                        : "1px solid hsl(var(--hatch-flow-border) / 0.35)",
                  background: isCorrect
                    ? REVEAL.ok.fillDim
                    : isWrong
                      ? REVEAL.bad.fillSoft
                      : sel
                        ? accentDim
                        : "hsl(var(--card))",
                  cursor: locked ? "default" : "pointer",
                  outline: "none",
                  boxShadow: isCorrect
                    ? `0 0 28px ${REVEAL.ok.glow}`
                    : isWrong
                      ? `0 0 24px ${REVEAL.bad.glow}`
                      : sel && !revealed
                        ? `0 0 16px ${accentGlow}`
                        : "0 4px 16px hsl(var(--foreground) / 0.04)",
                  transition: "border-color 0.2s, background 0.2s, box-shadow 0.2s",
                }}
              >
                <div
                  style={{
                    height: 3,
                    background: isCorrect ? REVEAL.ok.stroke : isWrong ? REVEAL.bad.stroke : sel ? accent : "transparent",
                    transition: "background 0.2s",
                  }}
                />

                <div style={{ padding: "14px 14px 12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <VinylRecord accent={vinylAccent} spinning={isActive} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: f,
                          fontWeight: 800,
                          fontSize: "0.94rem",
                          color: "hsl(var(--foreground))",
                          lineHeight: 1.2,
                        }}
                      >
                        {t.name}
                      </div>
                      <div
                        style={{
                          display: "inline-block",
                          marginTop: 4,
                          padding: "2px 7px",
                          borderRadius: 99,
                          background: pillBg,
                          border: `1px solid ${pillBorder}`,
                          fontFamily: f,
                          fontSize: "0.54rem",
                          fontWeight: 800,
                          letterSpacing: "0.08em",
                          color: pillColor,
                          textTransform: "uppercase",
                        }}
                      >
                        {meta.label}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.72rem",
                      color: "hsl(var(--muted-foreground))",
                      lineHeight: 1.45,
                      marginBottom: 10,
                    }}
                  >
                    {meta.tagline}
                  </div>

                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.76rem",
                      color: "hsl(var(--muted-foreground))",
                      lineHeight: 1.45,
                      marginBottom: 12,
                    }}
                  >
                    {t.vibe}
                  </div>

                  <Equalizer active={isActive} accent={eqAccent} />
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
                borderRadius: 13,
                border: "none",
                cursor: "pointer",
                fontFamily: f,
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                fontSize: "0.84rem",
                background: "hsl(var(--hatch-flow-accent))",
                color: "hsl(var(--hatch-flow-accent-foreground))",
                boxShadow: "0 8px 24px hsl(var(--hatch-flow-accent) / 0.25)",
              }}
            >
              Lock in track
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
                border: `1px solid ${
                  selectedId === r.correctTrackId ? REVEAL.ok.border : REVEAL.bad.border
                }`,
                background:
                  selectedId === r.correctTrackId
                    ? `linear-gradient(145deg, ${REVEAL.ok.fillSoft}, hsl(var(--card)))`
                    : `linear-gradient(145deg, ${REVEAL.bad.fillSoft}, hsl(var(--card)))`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background:
                      selectedId === r.correctTrackId
                        ? "hsl(var(--success) / 0.15)"
                        : "hsl(var(--destructive) / 0.12)",
                    border: `1px solid ${
                      selectedId === r.correctTrackId
                        ? "hsl(var(--success) / 0.35)"
                        : "hsl(var(--destructive) / 0.32)"
                    }`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.9rem",
                  }}
                >
                  {selectedId === r.correctTrackId ? "✓" : "✗"}
                </div>
                <div
                  style={{
                    fontFamily: f,
                    fontSize: "0.6rem",
                    letterSpacing: "0.12em",
                    fontWeight: 800,
                    color:
                      selectedId === r.correctTrackId ? "hsl(var(--success))" : "hsl(var(--destructive))",
                    textTransform: "uppercase",
                  }}
                >
                  {selectedId === r.correctTrackId ? "Correct read" : "Not quite — here's why"}
                </div>
              </div>
              <p
                style={{
                  margin: "0 0 14px",
                  fontFamily: f,
                  fontSize: "0.86rem",
                  lineHeight: 1.58,
                  color: "hsl(var(--foreground) / 0.92)",
                }}
              >
                {r.feedback}
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {roundWrong && (
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    onClick={retryRound}
                    style={{
                      width: "100%",
                      padding: "12px",
                      borderRadius: 11,
                      border: "1px solid hsl(var(--hatch-flow-accent) / 0.45)",
                      cursor: "pointer",
                      fontFamily: f,
                      fontWeight: 700,
                      fontSize: "0.85rem",
                      background: "hsl(var(--hatch-flow-accent) / 0.1)",
                      color: "hsl(var(--foreground))",
                    }}
                  >
                    Try again
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  onClick={nextRound}
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: 11,
                    border: "1px solid hsl(var(--hatch-flow-border) / 0.35)",
                    cursor: "pointer",
                    fontFamily: f,
                    fontWeight: 700,
                    fontSize: "0.85rem",
                    background: "hsl(var(--hatch-flow-highlight) / 0.12)",
                    color: "hsl(var(--foreground))",
                  }}
                >
                  {isLast ? "See final score" : "Next round →"}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
