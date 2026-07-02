"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { PitchJudgeScreen } from "../screenFlowTypes";

export interface PitchJudgeProps {
  screen: PitchJudgeScreen;
  onComplete: () => void;
  onWrong?: () => void;
  onCorrect?: () => void;
}

// Uses global design tokens (dashboard/home) — no hex codes
const fontApp = "var(--font-app)";

/** Strong = theme blue; weak = theme amber — no green/red. */
const STRONG_THEME = {
  color: "var(--blue)",
  border: "var(--bb)",
  bg: "var(--bt)",
  glow: "color-mix(in oklab, var(--blue) 24%, transparent)",
  shadow: "0 4px 20px color-mix(in oklab, var(--blue) 28%, transparent)",
  hoverGlow: "0 0 20px color-mix(in oklab, var(--blue) 30%, transparent)",
} as const;

const WEAK_THEME = {
  color: "var(--a)",
  border: "var(--ab)",
  bg: "var(--at)",
  glow: "color-mix(in oklab, var(--a) 22%, transparent)",
  shadow: "0 4px 20px color-mix(in oklab, var(--a) 22%, transparent)",
  hoverGlow: "0 0 20px color-mix(in oklab, var(--a) 28%, transparent)",
} as const;

function pitchTheme(isStrong: boolean) {
  return isStrong ? STRONG_THEME : WEAK_THEME;
}

export function PitchJudge({ screen, onComplete, onWrong, onCorrect }: PitchJudgeProps) {
  const rawPitches = screen.payload?.pitches;
  const pitches = Array.isArray(rawPitches) ? rawPitches : [];

  const [idx,      setIdx]      = useState(0);
  const [correct,  setCorrect]  = useState(0);
  const [stamp,    setStamp]    = useState<"fire" | "weak" | null>(null);
  const [flyDir,   setFlyDir]   = useState<"fire" | "weak" | null>(null);
  const [verdict,  setVerdict]  = useState<PitchJudgeScreen["payload"]["pitches"][number] | null>(null);
  const [scorePct, setScorePct] = useState(0);
  const [displayScorePct, setDisplayScorePct] = useState(0);
  const [done,     setDone]     = useState(false);
  const [busy,     setBusy]     = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const total = pitches.length;

  // If no pitches are configured, just auto-complete this step gracefully
  useEffect(() => {
    if (total === 0) {
      onComplete();
    }
  }, [total, onComplete]);

  // Count-up animation for score display
  useEffect(() => {
    if (displayScorePct === scorePct) return;
    const start = displayScorePct;
    const diff = scorePct - start;
    const duration = 400;
    const startTime = performance.now();
    const tick = () => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = 1 - (1 - t) * (1 - t);
      setDisplayScorePct(Math.round(start + diff * eased));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [scorePct, displayScorePct]);

  function later(ms: number, fn: () => void) {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
  }
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function swipe(calledFire: boolean) {
    if (busy || done || total === 0) return;
    setBusy(true);
    const pitch = pitches[idx];

    setStamp(calledFire ? "fire" : "weak");
    later(180, () => setFlyDir(calledFire ? "fire" : "weak"));
    later(500, () => {
      const right = calledFire === pitch.isStrong;
      if (!right) onWrong?.();
      if (right) onCorrect?.();
      const nc = correct + (right ? 1 : 0);
      setCorrect(nc);
      setScorePct(Math.round((nc / (idx + 1)) * 100));
      setVerdict(pitch);
    });
    later(1400, () => {
      setStamp(null);
      setFlyDir(null);
      setBusy(false);
      const next = idx + 1;
      if (next >= total) {
        setDone(true);
        onComplete();
      } else {
        setIdx(next);
      }
    });
  }

  const pitch = pitches[idx];

  const baseBorder = "1px solid var(--line2)";

  const cardBorder = stamp === "fire"
    ? `1px solid ${STRONG_THEME.border}`
    : stamp === "weak"
    ? `1px solid ${WEAK_THEME.border}`
    : baseBorder;

  const cardGlow = stamp === "fire"
    ? `0 0 0 1px ${STRONG_THEME.glow}, 0 8px 32px ${STRONG_THEME.glow}`
    : stamp === "weak"
    ? `0 0 0 1px ${WEAK_THEME.glow}, 0 8px 32px ${WEAK_THEME.glow}`
    : "0 8px 24px hsl(var(--foreground) / 0.08)";

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "34px 20px 100px",
        width: "100%",
        gap: 14,
      }}
    >
      {/* ── .pj-arena ── */}
      <div style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>

        {/* .pj-counter */}
        <div style={{ fontFamily: fontApp, fontSize: "0.68rem", color: "hsl(var(--muted-foreground))", letterSpacing: "0.18em", textAlign: "center" }}>
          PITCH <span style={{ color: "var(--blue)" }}>{Math.min(idx + 1, total)}</span> OF{" "}
          <span style={{ color: "hsl(var(--muted-foreground))" }}>{total}</span>
        </div>

        {/* .pj-stack — card stage with cinematic stack */}
        <div
          style={{
            width: "100%",
            position: "relative",
            height: 260,
            perspective: 800,
            border: baseBorder,
            borderRadius: 14,
            background: "var(--s1)",
            padding: 6,
            boxShadow: "0 8px 26px hsl(var(--foreground) / 0.07)",
          }}
        >

          {/* Ghost card 2 — back of stack */}
          <motion.div
            initial={false}
            animate={{
              opacity: done || idx >= total - 2 ? 0 : 0.2,
              scale: 0.94,
              y: 8,
            }}
            transition={{ duration: 0.35 }}
            style={{
              position: "absolute",
              top: 16,
              left: 16,
              right: 16,
              bottom: 0,
              background: "linear-gradient(180deg, hsl(var(--muted)), hsl(var(--muted) / 0.6))",
              border: baseBorder,
              borderRadius: 14,
              zIndex: 0,
              boxShadow: "0 4px 12px hsl(var(--foreground) / 0.06)",
            }}
          />

          {/* Ghost card 1 — middle of stack */}
          <motion.div
            initial={false}
            animate={{
              opacity: done || idx >= total - 1 ? 0 : 0.4,
              scale: 0.97,
              y: 4,
            }}
            transition={{ duration: 0.35 }}
            style={{
              position: "absolute",
              top: 8,
              left: 8,
              right: 8,
              bottom: 0,
              background: "linear-gradient(180deg, hsl(var(--card)), hsl(var(--muted) / 0.4))",
              border: baseBorder,
              borderRadius: 14,
              zIndex: 1,
              boxShadow: "0 6px 20px hsl(var(--foreground) / 0.08)",
            }}
          />

          {/* Active card — cinematic enter one after the other */}
          <AnimatePresence mode="wait">
            {!done && pitch && (
              <motion.div
                key={idx}
                initial={{ y: 72, scale: 0.88, opacity: 0, filter: "blur(6px)" }}
                animate={{ y: 0, scale: 1, opacity: 1, filter: "blur(0px)" }}
                transition={{
                  duration: 0.55,
                  ease: [0.22, 1, 0.36, 1],
                }}
                exit={{
                  x: flyDir === "fire" ? "120%" : flyDir === "weak" ? "-120%" : 0,
                  rotate: flyDir === "fire" ? 12 : flyDir === "weak" ? -12 : 0,
                  opacity: 0,
                  scale: 0.96,
                }}
                style={{ position: "absolute", inset: 0, zIndex: 2 }}
              >
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "linear-gradient(165deg, hsl(var(--card)), hsl(var(--muted) / 0.25))",
                    border: cardBorder,
                    borderRadius: 14,
                    position: "relative",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: cardGlow,
                    transition: "box-shadow 0.2s, border-color 0.2s",
                  }}
                >
                  {/* Top accent bar */}
                  <div
                    aria-hidden
                    style={{
                      height: 4,
                      background: "linear-gradient(90deg, hsl(var(--hatch-flow-accent) / 0.5), hsl(var(--hatch-flow-accent) / 0.15))",
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      zIndex: 1,
                    }}
                  />

                  {/* .pj-card-tag */}
                  <div
                    style={{
                      fontFamily: fontApp,
                      fontSize: "0.62rem",
                      color: "hsl(var(--muted-foreground))",
                      padding: "14px 20px 8px",
                      letterSpacing: "0.16em",
                      textTransform: "uppercase",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      position: "relative",
                      zIndex: 1,
                    }}
                  >
                    <span aria-hidden style={{ opacity: 0.8 }}>▸</span>
                    {pitch.tag ?? `Pitch ${idx + 1} of ${total}`}
                  </div>

                  {/* .pj-card-body */}
                  <div
                    style={{
                      flex: 1,
                      padding: "14px 22px 20px",
                      fontSize: "1rem",
                      lineHeight: 1.7,
                      color: "hsl(var(--foreground))",
                      fontStyle: "italic",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      position: "relative",
                      zIndex: 1,
                    }}
                  >
                    <span
                      aria-hidden
                      style={{
                        fontSize: "2.2rem",
                        color: "hsl(var(--border))",
                        lineHeight: 0,
                        fontStyle: "normal",
                        flexShrink: 0,
                      }}
                    >
                      "
                    </span>
                    <span style={{ flex: 1 }}>{pitch.text}</span>
                  </div>

                  {/* Strong stamp */}
                  <AnimatePresence>
                    {stamp === "fire" && (
                      <motion.div
                        initial={{ scale: 1.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 320, damping: 18 }}
                        style={{
                          position: "absolute",
                          top: "50%", left: "50%",
                          transform: "translate(-50%, -50%) rotate(-8deg)",
                          fontFamily: fontApp,
                          fontWeight: 900,
                          fontSize: "2rem",
                          letterSpacing: "0.12em",
                          textTransform: "uppercase",
                          padding: "8px 24px",
                          border: `3px solid ${STRONG_THEME.color}`,
                          color: STRONG_THEME.color,
                          background: STRONG_THEME.bg,
                          pointerEvents: "none",
                          zIndex: 10,
                          boxShadow: STRONG_THEME.shadow,
                        }}
                      >
                        Strong
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Weak stamp */}
                  <AnimatePresence>
                    {stamp === "weak" && (
                      <motion.div
                        initial={{ scale: 1.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 320, damping: 18 }}
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: "50%",
                          transform: "translate(-50%, -50%) rotate(-8deg)",
                          fontFamily: fontApp,
                          fontWeight: 900,
                          fontSize: "2rem",
                          letterSpacing: "0.12em",
                          textTransform: "uppercase",
                          padding: "8px 24px",
                          border: `3px solid ${WEAK_THEME.color}`,
                          color: WEAK_THEME.color,
                          background: WEAK_THEME.bg,
                          pointerEvents: "none",
                          zIndex: 10,
                          boxShadow: WEAK_THEME.shadow,
                        }}
                      >
                        Weak
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* .pj-swipe-row */}
        {!done && (
          <div style={{ display: "flex", gap: 16, width: "100%" }}>
            <SwipeBtn label="Weak" variant="weak" disabled={busy} onClick={() => swipe(false)} />
            <SwipeBtn label="Strong" variant="fire" disabled={busy} onClick={() => swipe(true)} />
          </div>
        )}

        {/* verdict / done area */}
        <AnimatePresence mode="wait">
          {verdict && !done && <VerdictSlide key={`v-${idx}`} pitch={verdict} />}
          {done && <DoneBanner key="done" pct={displayScorePct} />}
        </AnimatePresence>

        {/* .pj-score-row */}
        <div style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, marginTop: 2 }}>
          <span style={{ fontFamily: fontApp, fontSize: "0.65rem", color: "hsl(var(--muted-foreground))", whiteSpace: "nowrap" }}>
            ACCURACY
          </span>
          <div style={{ flex: 1, height: 5, background: "var(--s2)", border: "1px solid var(--line2)", borderRadius: 999, overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: `${displayScorePct}%`,
              background: "linear-gradient(90deg, var(--blue-h), var(--blue))",
              boxShadow: "0 0 8px color-mix(in oklab, var(--blue) 25%, transparent)",
              transition: "width 0.4s cubic-bezier(.34,1.2,.64,1)",
            }} />
          </div>
          <span style={{ fontFamily: fontApp, fontSize: "0.65rem", color: "hsl(var(--muted-foreground))", minWidth: 28, whiteSpace: "nowrap" }}>
            {displayScorePct > 0 ? `${displayScorePct}%` : "—"}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── SwipeBtn  ·  .pj-swipe-btn ──────────────────────────────────────────────

function SwipeBtn({ label, variant, disabled, onClick }: {
  label: string;
  variant: "fire" | "weak";
  disabled: boolean;
  onClick: () => void;
}) {
  const theme = variant === "fire" ? STRONG_THEME : WEAK_THEME;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        flex: 1,
        padding: 14,
        border: `1px solid ${theme.border}`,
        background: "var(--s1)",
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: fontApp,
        fontWeight: 900,
        fontSize: "1.05rem",
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        color: theme.color,
        borderRadius: 12,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        opacity: disabled ? 0.5 : 1,
        outline: "none",
        transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s",
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        const b = e.currentTarget as HTMLButtonElement;
        b.style.background = theme.bg;
        b.style.borderColor = theme.color;
        b.style.boxShadow = theme.hoverGlow;
      }}
      onMouseLeave={(e) => {
        const b = e.currentTarget as HTMLButtonElement;
        b.style.background = "var(--s1)";
        b.style.borderColor = theme.border;
        b.style.boxShadow = "none";
      }}
    >
      {label}
    </button>
  );
}

// ── VerdictSlide  ·  .pj-verdict-slide ──────────────────────────────────────

function VerdictSlide({ pitch }: { pitch: PitchJudgeProps["screen"]["payload"]["pitches"][0] }) {
  const theme = pitchTheme(pitch.isStrong);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      style={{
        width: "100%",
        background: "var(--s1)",
        border: "1px solid var(--line2)",
        borderRadius: 12,
        overflow: "hidden",
      }}
    >
      {/* top row: badge + quote */}
      <div style={{ display: "flex", alignItems: "center", borderBottom: "1px solid var(--line2)" }}>
        {/* .pj-verdict-badge */}
        <div style={{
          padding: "11px 16px",
          fontFamily: fontApp,
          fontWeight: 900,
          fontSize: "0.85rem",
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          background: theme.bg,
          color: theme.color,
          borderRight: `1px solid ${theme.border}`,
          flexShrink: 0,
        }}>
          {pitch.isStrong ? "Strong" : "Weak"}
        </div>
        {/* .pj-verdict-quote */}
        <div style={{
          flex: 1,
          padding: "11px 14px",
          fontStyle: "italic",
          fontSize: "0.83rem",
          color: "hsl(var(--muted-foreground))",
          lineHeight: 1.45,
        }}>
          {pitch.quote ?? pitch.feedback}
        </div>
      </div>
      {/* .pj-verdict-body */}
      <div style={{
        padding: "12px 14px",
        fontFamily: fontApp,
        fontSize: "0.75rem",
        lineHeight: 1.6,
        color: "hsl(var(--card-foreground) / 0.85)",
      }}>
        {pitch.verdict ?? pitch.feedback}
      </div>
    </motion.div>
  );
}

// ── DoneBanner  ·  .pj-done-banner ──────────────────────────────────────────

function DoneBanner({ pct }: { pct: number }) {
  return (
    <motion.div
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 18 }}
      style={{
        width: "100%",
        padding: 16,
        textAlign: "center",
        background: "color-mix(in oklab, var(--blue) 7%, var(--s1))",
        border: `1px solid ${STRONG_THEME.border}`,
        borderRadius: 12,
      }}
    >
      <div style={{
        fontFamily: fontApp,
        fontWeight: 900,
        fontSize: "1.3rem",
        letterSpacing: "0.05em",
        textTransform: "uppercase",
        color: "var(--blue)",
        marginBottom: 4,
      }}>
        CALIBRATION COMPLETE · {pct}% ACCURACY
      </div>
      <div style={{
        fontFamily: fontApp,
        fontSize: "0.7rem",
        color: "hsl(var(--muted-foreground))",
        letterSpacing: "0.08em",
      }}>
        {pct >= 75
          ? "// INSTINCT SHARP — YOU'RE READY TO JUDGE LIVE CALLS"
          : "// KEEP TRAINING — REVIEW THE VERDICTS ABOVE"}
      </div>
    </motion.div>
  );
}