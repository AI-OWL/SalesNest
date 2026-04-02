"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { PersonalityJukeboxScreen } from "../screenFlowTypes";
import { mockPersonalityJukeboxPayload } from "../screenFlowMockData";

const f = "var(--font-app)";

// Each personality type has a distinct color identity
const PERSONALITY_THEME: Record<string, {
  accent: string;
  accentDim: string;
  accentGlow: string;
  label: string;
  tagline: string;
}> = {
  driver:     { accent: "#e05a2b", accentDim: "#e05a2b18", accentGlow: "#e05a2b44", label: "Driver",     tagline: "Speed. Outcomes. No fluff." },
  expressive: { accent: "#9b5de5", accentDim: "#9b5de518", accentGlow: "#9b5de544", label: "Expressive", tagline: "Energy. Story. Inspire." },
  analytical: { accent: "#2196f3", accentDim: "#2196f318", accentGlow: "#2196f344", label: "Analytical", tagline: "Proof. Precision. Logic." },
  amiable:    { accent: "#26a69a", accentDim: "#26a69a18", accentGlow: "#26a69a44", label: "Amiable",    tagline: "Warmth. Safety. Trust." },
};

// Animated equalizer — larger, personality-colored
function Equalizer({ active, accent, bars = 9 }: { active: boolean; accent: string; bars?: number }) {
  const heights = [10, 22, 14, 28, 18, 24, 12, 26, 16];
  return (
    <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 32 }}>
      {Array.from({ length: bars }, (_, i) => {
        const h = heights[i % heights.length] ?? 12;
        return (
          <motion.div key={i}
            animate={active
              ? { height: [h * 0.3, h, h * 0.5, h * 0.82, h * 0.4, h * 0.9] }
              : { height: 3 }
            }
            transition={{ repeat: active ? Infinity : 0, duration: 0.32 + i * 0.038, ease: "easeInOut" }}
            style={{
              width: 4, borderRadius: 2, flexShrink: 0,
              background: active ? accent : "rgba(255,255,255,0.12)",
              boxShadow: active ? `0 0 8px ${accent}88` : "none",
            }}
          />
        );
      })}
    </div>
  );
}

// Vinyl record SVG
function VinylRecord({ accent, spinning }: { accent: string; spinning: boolean }) {
  return (
    <motion.div
      animate={{ rotate: spinning ? 360 : 0 }}
      transition={{ duration: 2.5, repeat: spinning ? Infinity : 0, ease: "linear" }}
      style={{ width: 44, height: 44, flexShrink: 0 }}
    >
      <svg viewBox="0 0 44 44" width="44" height="44">
        <circle cx="22" cy="22" r="21" fill="#1a1a2e" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
        <circle cx="22" cy="22" r="17" fill="transparent" stroke="rgba(255,255,255,0.06)" strokeWidth="2" />
        <circle cx="22" cy="22" r="13" fill="transparent" stroke="rgba(255,255,255,0.06)" strokeWidth="1.5" />
        <circle cx="22" cy="22" r="9" fill="transparent" stroke="rgba(255,255,255,0.06)" strokeWidth="1.2" />
        <circle cx="22" cy="22" r="5" fill={accent} opacity="0.9" />
        <circle cx="22" cy="22" r="2" fill="rgba(255,255,255,0.9)" />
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
    () => (screen.payload?.rounds?.length ? screen.payload.rounds : mockPersonalityJukeboxPayload.rounds) as NonNullable<PersonalityJukeboxScreen["payload"]["rounds"]>,
    [screen.payload?.rounds],
  );

  const [roundIndex, setRoundIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locked,     setLocked]     = useState(false);
  const [revealed,   setRevealed]   = useState(false);
  const [score,      setScore]      = useState(0);
  const [showEnd,    setShowEnd]    = useState(false);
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

  const r      = rounds[roundIndex]!;
  const isLast = roundIndex >= rounds.length - 1;

  function lockIn() {
    if (!selectedId || locked) return;
    setLocked(true); setRevealed(true);
    if (selectedId === r.correctTrackId) setScore(s => s + 1);
  }

  function nextRound() {
    if (isLast) { setShowEnd(true); return; }
    setRoundIndex(i => i + 1);
    setSelectedId(null); setLocked(false); setRevealed(false);
  }

  // ── END SCREEN ──
  if (showEnd) {
    const pct = Math.round((score / rounds.length) * 100);
    return (
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
        style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 20px 100px", width: "100%" }}>
        <div style={{ width: "100%", maxWidth: 420, borderRadius: 24, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))", padding: "36px 28px", textAlign: "center", boxShadow: "0 16px 56px hsl(var(--foreground) / 0.1)" }}>
          {/* Score ring */}
          <div style={{ position: "relative", width: 96, height: 96, margin: "0 auto 20px" }}>
            <svg width="96" height="96" viewBox="0 0 96 96" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="48" cy="48" r="42" fill="none" stroke="hsl(var(--muted) / 0.25)" strokeWidth="5" />
              <motion.circle cx="48" cy="48" r="42" fill="none" stroke="hsl(var(--primary))" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 42}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - pct / 100) }}
                transition={{ duration: 1.2, ease: "easeOut", delay: 0.2 }} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontFamily: f, fontWeight: 900, fontSize: "1.6rem", color: "hsl(var(--foreground))", lineHeight: 1 }}>{score}/{rounds.length}</span>
              <span style={{ fontFamily: f, fontSize: "0.6rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>tracks</span>
            </div>
          </div>
          <div style={{ fontFamily: f, fontWeight: 800, fontSize: "1.25rem", color: "hsl(var(--foreground))", marginBottom: 10 }}>
            {score === rounds.length ? "Perfect ear" : score >= rounds.length * 0.66 ? "Sharp instincts" : "Keep listening"}
          </div>
          <p style={{ fontFamily: f, fontSize: "0.86rem", lineHeight: 1.65, color: "hsl(var(--muted-foreground))", margin: "0 0 12px" }}>
            {score === rounds.length ? "You matched every vibe — keep listening for tempo, not just words." : "Replay and notice whether they want proof, pace, story, or safety."}
          </p>
          <p style={{ fontFamily: f, fontSize: "0.75rem", color: "hsl(var(--muted-foreground))", margin: 0 }}>
            Use <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> in the bar below to move on.
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 16px 100px", width: "100%", overflowY: "auto" }}>
      <div style={{ width: "100%", maxWidth: 560 }}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: f, fontSize: "0.58rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            Personality Jukebox
          </div>
          <div style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 700, color: "hsl(var(--primary))" }}>
            Round {roundIndex + 1} / {rounds.length}
          </div>
        </div>

        {/* Progress bar */}
        <div style={{ height: 4, borderRadius: 99, background: "hsl(var(--muted) / 0.4)", overflow: "hidden", marginBottom: 18 }}>
          <motion.div initial={false}
            animate={{ width: `${((roundIndex + (revealed ? 1 : 0)) / rounds.length) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg, hsl(var(--primary)), hsl(var(--accent)))" }} />
        </div>

        {/* Prospect cue card */}
        <motion.div key={roundIndex}
          initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          style={{
            borderRadius: 16, border: "1px solid hsl(var(--border))",
            background: "hsl(var(--card))", padding: "16px 18px", marginBottom: 20,
            boxShadow: "0 6px 24px hsl(var(--foreground) / 0.06)",
            position: "relative", overflow: "hidden",
          }}>
          {/* Left accent bar */}
          <div style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: "0 3px 3px 0", background: "linear-gradient(180deg, hsl(var(--primary)), hsl(var(--primary) / 0.3))" }} />
          <div style={{ fontFamily: f, fontSize: "0.52rem", letterSpacing: "0.14em", color: "hsl(var(--primary))", fontWeight: 800, marginBottom: 8, paddingLeft: 10, textTransform: "uppercase" }}>
            Prospect cue
          </div>
          <p style={{ margin: 0, fontFamily: f, fontSize: "0.96rem", lineHeight: 1.58, color: "hsl(var(--foreground))", fontWeight: 600, paddingLeft: 10 }}>
            {r.scenario}
          </p>
        </motion.div>

        {/* Track selection label */}
        <div style={{ fontFamily: f, fontSize: "0.58rem", letterSpacing: "0.12em", color: "hsl(var(--muted-foreground))", fontWeight: 800, marginBottom: 12, textTransform: "uppercase" }}>
          Which style matches this buyer?
        </div>

        {/* Track cards — 2x2 grid, each with strong personality identity */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
          {r.tracks.map(t => {
            const theme    = PERSONALITY_THEME[t.personalityType.toLowerCase()] ?? PERSONALITY_THEME.driver!;
            const sel      = selectedId === t.id;
            const isCorrect= revealed && t.id === r.correctTrackId;
            const isWrong  = revealed && sel && t.id !== r.correctTrackId;
            const dimmed   = revealed && t.id !== r.correctTrackId && !sel;
            const isActive = sel || isCorrect || isWrong;

            return (
              <motion.button key={t.id} type="button" disabled={locked}
                onClick={() => !locked && setSelectedId(cur => cur === t.id ? null : t.id)}
                animate={{
                  opacity: dimmed ? 0.22 : 1,
                  scale: isCorrect ? 1.02 : 1,
                }}
                whileTap={{ scale: locked ? 1 : 0.97 }}
                style={{
                  textAlign: "left", padding: 0, overflow: "hidden",
                  borderRadius: 16,
                  border: isCorrect
                    ? `2px solid ${theme.accent}`
                    : isWrong
                      ? "2px solid hsl(var(--destructive) / 0.5)"
                      : sel
                        ? `2px solid ${theme.accent}88`
                        : "1px solid hsl(var(--border))",
                  background: isCorrect
                    ? theme.accentDim
                    : isWrong
                      ? "hsl(var(--destructive) / 0.06)"
                      : sel
                        ? theme.accentDim
                        : "hsl(var(--card))",
                  cursor: locked ? "default" : "pointer",
                  outline: "none",
                  boxShadow: isCorrect
                    ? `0 0 24px ${theme.accentGlow}`
                    : sel && !revealed
                      ? `0 0 16px ${theme.accentGlow}`
                      : "0 4px 16px hsl(var(--foreground) / 0.04)",
                  transition: "border-color 0.2s, background 0.2s, box-shadow 0.2s",
                }}>

                {/* Accent top stripe — distinct per personality */}
                <div style={{ height: 3, background: isCorrect || sel || isWrong ? theme.accent : "transparent", transition: "background 0.2s" }} />

                <div style={{ padding: "14px 14px 12px" }}>
                  {/* Top row: vinyl record + name */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <VinylRecord accent={theme.accent} spinning={isActive} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontFamily: f, fontWeight: 800, fontSize: "0.94rem", color: "hsl(var(--foreground))", lineHeight: 1.2 }}>{t.name}</div>
                      {/* Personality tag */}
                      <div style={{
                        display: "inline-block", marginTop: 4,
                        padding: "2px 7px", borderRadius: 99,
                        background: theme.accentDim,
                        border: `1px solid ${theme.accent}44`,
                        fontFamily: f, fontSize: "0.54rem", fontWeight: 800,
                        letterSpacing: "0.08em", color: theme.accent,
                        textTransform: "uppercase",
                      }}>
                        {theme.label}
                      </div>
                    </div>
                  </div>

                  {/* Vibe description */}
                  <div style={{ fontFamily: f, fontSize: "0.76rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.45, marginBottom: 12 }}>
                    {t.vibe}
                  </div>

                  {/* Equalizer bars */}
                  <Equalizer active={isActive} accent={theme.accent} />
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Lock in button */}
        <AnimatePresence>
          {selectedId && !locked && (
            <motion.button type="button"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              whileHover={{ y: -2 }}
              onClick={lockIn}
              style={{
                width: "100%", padding: "14px", borderRadius: 13, border: "none",
                cursor: "pointer", fontFamily: f, fontWeight: 800,
                letterSpacing: "0.08em", textTransform: "uppercase", fontSize: "0.84rem",
                background: "hsl(var(--foreground))", color: "hsl(var(--background))",
                boxShadow: "0 8px 24px hsl(var(--foreground) / 0.2)",
              }}>
              Lock in track
            </motion.button>
          )}
        </AnimatePresence>

        {/* Feedback reveal */}
        <AnimatePresence>
          {revealed && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              style={{ marginTop: 14, padding: "16px 18px", borderRadius: 14, border: "1px solid hsl(var(--border))", background: "linear-gradient(135deg, hsl(var(--muted) / 0.3), hsl(var(--card)))" }}>
              {/* Result badge */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <div style={{
                  width: 28, height: 28, borderRadius: 8,
                  background: selectedId === r.correctTrackId ? "hsl(var(--success) / 0.15)" : "hsl(var(--destructive) / 0.12)",
                  border: `1px solid ${selectedId === r.correctTrackId ? "hsl(var(--success) / 0.35)" : "hsl(var(--destructive) / 0.32)"}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.9rem",
                }}>
                  {selectedId === r.correctTrackId ? "✓" : "✗"}
                </div>
                <div style={{ fontFamily: f, fontSize: "0.6rem", letterSpacing: "0.12em", fontWeight: 800, color: selectedId === r.correctTrackId ? "hsl(var(--success))" : "hsl(var(--destructive))", textTransform: "uppercase" }}>
                  {selectedId === r.correctTrackId ? "Correct read" : "Not quite — here's why"}
                </div>
              </div>
              <p style={{ margin: "0 0 14px", fontFamily: f, fontSize: "0.86rem", lineHeight: 1.58, color: "hsl(var(--foreground) / 0.9)" }}>
                {r.feedback}
              </p>
              <motion.button type="button" whileHover={{ y: -1 }} onClick={nextRound}
                style={{ width: "100%", padding: "12px", borderRadius: 11, border: "1px solid hsl(var(--border))", cursor: "pointer", fontFamily: f, fontWeight: 700, fontSize: "0.85rem", background: "hsl(var(--primary) / 0.1)", color: "hsl(var(--foreground))" }}>
                {isLast ? "See final score" : "Next round →"}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}