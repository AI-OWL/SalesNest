"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence, useAnimation } from "framer-motion";
import { UserRound } from "lucide-react";
import type { QualificationFunnelScreen, QualificationFunnelProspect } from "../screenFlowTypes";

export interface QualificationFunnelProps {
  screen: QualificationFunnelScreen;
  /** Called when round is done. Pass false when failed (score < threshold), true when passed. */
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
}

const fontApp = "var(--font-app)";

const INITIAL_SCORE = 100;
const SCORE_CORRECT = 10;
const SCORE_WRONG = -15;

/** Person-only cues — firmographics never fill these columns (see legacy org line below if present). */
function prospectCueCells(p: QualificationFunnelProspect): { label: string; value: string }[] {
  const v1 = (p.painOrGoal ?? "").trim() || "—";
  const v2 = (p.styleCue ?? "").trim() || "—";
  const v3 = (p.personalStake ?? "").trim() || "—";
  return [
    { label: "Their need", value: v1 },
    { label: "How they buy", value: v2 },
    { label: "What's at stake", value: v3 },
  ];
}

function legacyOrgContextLine(p: QualificationFunnelProspect): string | null {
  const parts: string[] = [];
  if (p.companySize?.trim()) parts.push(p.companySize.trim());
  if (p.techStack?.trim()) parts.push(p.techStack.trim());
  if (p.teamStructure?.trim()) parts.push(p.teamStructure.trim());
  return parts.length ? parts.join(" · ") : null;
}

/** Column accents: distinct hues so the three cues read as different signal types (not answer spoilers). */
const GATE_CELL_ACCENT: readonly {
  border: string;
  labelColor: string;
  glow: string;
}[] = [
  {
    border: "hsl(var(--success) / 0.45)",
    labelColor: "hsl(var(--success))",
    glow: "hsl(var(--success) / 0.08)",
  },
  {
    border: "hsl(var(--accent) / 0.42)",
    labelColor: "hsl(var(--accent))",
    glow: "hsl(var(--accent) / 0.1)",
  },
  {
    border: "hsl(var(--warning) / 0.5)",
    labelColor: "hsl(var(--warning))",
    glow: "hsl(var(--warning) / 0.1)",
  },
];

const blockCardStyle: React.CSSProperties = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 20,
  overflow: "hidden",
  boxShadow:
    "0 8px 40px hsl(var(--foreground) / 0.08), 0 2px 12px hsl(var(--hatch-flow-accent) / 0.06)",
  position: "relative",
};

// ─── Flowing arrows animation ────────────────────────────────────────────────
function FlowingArrows() {
  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
        paddingTop: 6,
      }}
    >
      <div
        style={{
          fontFamily: fontApp,
          fontSize: "0.62rem",
          color: "hsl(var(--hatch-flow-accent) / 0.8)",
          letterSpacing: "0.14em",
          fontWeight: 700,
          marginBottom: 2,
        }}
      >
        LEADS
      </div>
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          animate={{ opacity: [0.2, 0.9, 0.2], y: [0, 4, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.28, ease: "easeInOut" }}
          style={{ color: "hsl(var(--hatch-flow-accent) / 0.7)", fontSize: "0.75rem", lineHeight: 1 }}
        >
          ↓
        </motion.div>
      ))}
    </div>
  );
}

// ─── Pipeline score bar ───────────────────────────────────────────────────────
function PipelineBar({ score, max }: { score: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (score / max) * 100));
  const color =
    pct >= 70
      ? "hsl(var(--success))"
      : pct >= 40
      ? "hsl(var(--warning))"
      : "hsl(var(--destructive))";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: fontApp,
          fontSize: "0.68rem",
          fontWeight: 700,
          letterSpacing: "0.1em",
          color: "hsl(var(--muted-foreground))",
          textTransform: "uppercase",
        }}
      >
        <span>Pipeline Score</span>
        <span style={{ color }}>{score} XP</span>
      </div>
      <div
        style={{
          height: 7,
          borderRadius: 99,
          background: "hsl(var(--muted) / 0.5)",
          overflow: "hidden",
          border: "1px solid hsl(var(--border))",
        }}
      >
        <motion.div
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
          style={{
            height: "100%",
            borderRadius: 99,
            background: color,
            boxShadow: `0 0 10px ${color}88`,
          }}
        />
      </div>
    </div>
  );
}

// ─── Progress dots ────────────────────────────────────────────────────────────
function ProgressDots({ total, current }: { total: number; current: number }) {
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      {Array.from({ length: total }).map((_, i) => (
        <motion.div
          key={i}
          animate={{
            scale: i === current ? 1.25 : 1,
            background:
              i < current
                ? "hsl(var(--success))"
                : i === current
                ? "hsl(var(--hatch-flow-accent))"
                : "hsl(var(--muted-foreground) / 0.35)",
            boxShadow:
              i === current ? "0 0 8px hsl(var(--hatch-flow-accent) / 0.7)" : "none",
          }}
          transition={{ duration: 0.3 }}
          style={{
            width: i === current ? 22 : 8,
            height: 8,
            borderRadius: 99,
          }}
        />
      ))}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function QualificationFunnel({ screen, onComplete, onWrong }: QualificationFunnelProps) {
  const { prospects = [], instruction, initialScore = INITIAL_SCORE } = screen.payload ?? {};
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(initialScore);
  const [verdict, setVerdict] = useState<"qualify" | "disqualify" | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [awaitingFailChoice, setAwaitingFailChoice] = useState(false);
  const cardControls = useAnimation();

  const prospect = prospects[idx];
  const done = idx >= prospects.length;
  const passed = done && score >= 85;

  useEffect(() => {
    if (done) onComplete(passed);
  }, [done, passed, onComplete]);

  function tryAgainSameProspect() {
    setAwaitingFailChoice(false);
    setVerdict(null);
    setCorrect(null);
    setScore((s) => Math.max(0, s - SCORE_WRONG));
  }

  function skipToNextProspect() {
    setAwaitingFailChoice(false);
    setVerdict(null);
    setCorrect(null);
    setIdx((i) => i + 1);
  }

  async function handleVerdict(choice: "qualify" | "disqualify") {
    if (busy || !prospect || awaitingFailChoice) return;
    setBusy(true);
    setVerdict(choice);
    const right = choice === prospect.correctVerdict;
    setCorrect(right);
    setScore((s) => Math.max(0, s + (right ? SCORE_CORRECT : SCORE_WRONG)));

    if (!right) {
      onWrong?.();
      await cardControls.start({
        x: [0, -10, 10, -8, 8, -4, 4, 0],
        transition: { duration: 0.45, ease: "easeInOut" },
      });
      setBusy(false);
      setAwaitingFailChoice(true);
      return;
    }

    await cardControls.start({
      scale: [1, 1.025, 1],
      transition: { duration: 0.35 },
    });

    setTimeout(() => {
      setVerdict(null);
      setCorrect(null);
      setBusy(false);
      setIdx((i) => i + 1);
    }, 900);
  }

  // ── Done screen ──────────────────────────────────────────────────────────
  if (done) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "28px 24px 100px",
          width: "100%",
        }}
      >
        <div style={{ width: "100%", maxWidth: 440 }}>
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 18 }}
            style={{
              ...blockCardStyle,
              padding: "40px 32px",
              textAlign: "center",
              border: passed
                ? "1px solid hsl(var(--success) / 0.4)"
                : "1px solid hsl(var(--destructive) / 0.35)",
              background: passed
                ? "linear-gradient(180deg, hsl(var(--success) / 0.1) 0%, hsl(var(--card)) 100%)"
                : "linear-gradient(180deg, hsl(var(--destructive) / 0.08) 0%, hsl(var(--card)) 100%)",
            }}
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.15 }}
              style={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                margin: "0 auto 20px",
                background: passed ? "hsl(var(--success) / 0.2)" : "hsl(var(--destructive) / 0.2)",
                border: `2px solid ${passed ? "hsl(var(--success) / 0.55)" : "hsl(var(--destructive) / 0.5)"}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.8rem",
                boxShadow: passed
                  ? "0 0 30px hsl(var(--success) / 0.28)"
                  : "0 0 30px hsl(var(--destructive) / 0.25)",
              }}
            >
              {passed ? "✓" : "✕"}
            </motion.div>
            <div
              style={{
                fontFamily: fontApp,
                fontWeight: 800,
                fontSize: "1.4rem",
                color: passed ? "hsl(var(--success))" : "hsl(var(--destructive))",
                marginBottom: 8,
              }}
            >
              {passed ? "Round complete — Pass" : "Round complete — Fail"}
            </div>
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.95rem",
                fontWeight: 700,
                color: "hsl(var(--foreground) / 0.9)",
                marginBottom: 16,
              }}
            >
              Final score: {score} XP
            </div>
            <p
              style={{
                fontFamily: fontApp,
                fontSize: "0.88rem",
                color: "hsl(var(--foreground) / 0.75)",
                lineHeight: 1.6,
                margin: 0,
              }}
            >
              {passed
                ? "You qualified the pipeline well. Tap Continue to proceed."
                : "Review your ICP criteria and try again next time. Tap Continue to proceed."}
            </p>
          </motion.div>
        </div>
      </motion.div>
    );
  }

  // ── Active screen ────────────────────────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "28px 24px 100px",
        width: "100%",
      }}
    >
      <div style={{ width: "100%", maxWidth: 640 }}>
        <div style={blockCardStyle}>
          {/* ── Header ── */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "20px 26px",
              borderBottom: "1px solid hsl(var(--border))",
              background:
                "linear-gradient(180deg, hsl(var(--muted) / 0.5) 0%, hsl(var(--muted) / 0.25) 100%)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 13,
                  background:
                    "linear-gradient(145deg, hsl(var(--hatch-flow-accent) / 0.22), hsl(var(--hatch-flow-accent) / 0.08))",
                  border: "1px solid hsl(var(--hatch-flow-accent) / 0.35)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "hsl(var(--hatch-flow-accent))",
                  boxShadow: "0 2px 12px hsl(var(--hatch-flow-accent) / 0.18)",
                }}
              >
                <UserRound size={22} strokeWidth={2.2} />
              </div>
              <div>
                <span
                  style={{
                    fontFamily: fontApp,
                    fontWeight: 800,
                    fontSize: "1.2rem",
                    color: "hsl(var(--foreground))",
                    letterSpacing: "0.02em",
                  }}
                >
                  The Rapid Gatekeeper
                </span>
                <p
                  style={{
                    fontFamily: fontApp,
                    fontSize: "0.62rem",
                    fontWeight: 600,
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: "hsl(var(--muted-foreground))",
                    marginTop: 4,
                    marginBottom: 0,
                  }}
                >
                  Person-first — not company size or tech stack
                </p>
                {instruction && (
                  <p
                    style={{
                      fontFamily: fontApp,
                      fontSize: "0.76rem",
                      color: "hsl(var(--muted-foreground))",
                      marginTop: 6,
                      marginBottom: 0,
                      lineHeight: 1.4,
                    }}
                  >
                    {instruction}
                  </p>
                )}
                {!instruction && (
                  <p
                    style={{
                      fontFamily: fontApp,
                      fontSize: "0.76rem",
                      color: "hsl(var(--muted-foreground))",
                      marginTop: 6,
                      marginBottom: 0,
                      lineHeight: 1.4,
                    }}
                  >
                    Use their need, buying style, and personal stake. Org details alone don&apos;t qualify a
                    lead.
                  </p>
                )}
              </div>
            </div>
            {/* XP badge */}
            <motion.div
              key={score}
              initial={{ scale: 1.35, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
              style={{
                fontFamily: fontApp,
                fontSize: "0.88rem",
                fontWeight: 800,
color: "hsl(var(--warning))",
                background: "hsl(var(--warning) / 0.15)",
                border: "1px solid hsl(var(--warning) / 0.45)",
                  padding: "7px 14px",
                borderRadius: 11,
                letterSpacing: "0.04em",
                boxShadow: "0 0 14px hsl(var(--warning) / 0.15)",
              }}
            >
              {score} XP
            </motion.div>
          </div>

          <div
            style={{
              padding: "20px 26px",
              display: "flex",
              flexDirection: "column",
              gap: 16,
              position: "relative",
              minHeight: 540,
            }}
          >
            {/* Pipeline bar + progress dots row */}
            <div
              style={{ display: "flex", alignItems: "center", gap: 16 }}
            >
              <div style={{ flex: 1 }}>
                <PipelineBar score={score} max={initialScore + prospects.length * SCORE_CORRECT} />
              </div>
              <ProgressDots total={prospects.length} current={idx} />
            </div>

            {/* Drop channel */}
            <div
              aria-hidden
              style={{
                flex: 1,
                minHeight: 420,
                position: "relative",
                borderRadius: 18,
                border: "2px dashed hsl(var(--border))",
                background:
                  "linear-gradient(180deg, hsl(var(--muted) / 0.18) 0%, hsl(var(--hatch-flow-accent) / 0.04) 50%, hsl(var(--muted) / 0.12) 100%)",
                overflow: "hidden",
              }}
            >
              <FlowingArrows />

              {/* Subtle vertical guide line */}
              <div
                style={{
                  position: "absolute",
                  top: 52,
                  bottom: 0,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 1,
                  background:
                    "linear-gradient(180deg, hsl(var(--hatch-flow-accent) / 0.12) 0%, hsl(var(--hatch-flow-accent) / 0.06) 100%)",
                  pointerEvents: "none",
                }}
              />

              {/* Card drop zone */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={idx}
                    initial={{ y: -480, opacity: 0, scale: 0.88, rotate: -3 }}
                    animate={{ y: 0, opacity: 1, scale: 1, rotate: 0 }}
                    exit={{
                      y: 260,
                      opacity: 0,
                      scale: 0.9,
                      transition: { duration: 0.32, ease: "easeIn" },
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 90,
                      damping: 16,
                      mass: 0.9,
                    }}
                    style={{ width: "100%", maxWidth: 350 }}
                  >
                    <motion.div animate={cardControls}>
                      <ProspectCard
                        prospect={prospect}
                        verdict={verdict}
                        correct={correct}
                        onQualify={() => handleVerdict("qualify")}
                        onDisqualify={() => handleVerdict("disqualify")}
                        disabled={busy || awaitingFailChoice}
                      />
                    </motion.div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {awaitingFailChoice && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  marginTop: 4,
                }}
              >
                <button
                  type="button"
                  onClick={tryAgainSameProspect}
                  style={{
                    width: "100%",
                    padding: "13px 16px",
                    borderRadius: 12,
                    border: "1px solid hsl(var(--hatch-flow-accent) / 0.45)",
                    background: "hsl(var(--hatch-flow-accent) / 0.1)",
                    fontFamily: fontApp,
                    fontWeight: 800,
                    fontSize: "0.84rem",
                    color: "hsl(var(--foreground))",
                    cursor: "pointer",
                  }}
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={skipToNextProspect}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    borderRadius: 12,
                    border: "1px solid hsl(var(--border))",
                    background: "hsl(var(--muted) / 0.25)",
                    fontFamily: fontApp,
                    fontWeight: 600,
                    fontSize: "0.8rem",
                    color: "hsl(var(--muted-foreground))",
                    cursor: "pointer",
                  }}
                >
                  Next prospect
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Prospect card ────────────────────────────────────────────────────────────
function ProspectCard({
  prospect,
  verdict,
  correct,
  onQualify,
  onDisqualify,
  disabled,
}: {
  prospect: QualificationFunnelProspect;
  verdict: "qualify" | "disqualify" | null;
  correct: boolean | null;
  onQualify: () => void;
  onDisqualify: () => void;
  disabled: boolean;
}) {
  const showFeedback = verdict !== null && correct !== null;
  const [hoverQ, setHoverQ] = useState(false);
  const [hoverD, setHoverD] = useState(false);
  const legacyOrg = legacyOrgContextLine(prospect);

  return (
    <div
      style={{
        width: "100%",
        background: "linear-gradient(180deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.25) 100%)",
        border: showFeedback
          ? `1.5px solid ${correct ? "hsl(var(--success) / 0.5)" : "hsl(var(--destructive) / 0.55)"}`
          : "1px solid hsl(var(--border))",
        borderRadius: 16,
        overflow: "hidden",
        boxShadow: showFeedback
          ? correct
            ? "0 0 24px hsl(var(--success) / 0.22), 0 4px 20px hsl(var(--foreground) / 0.06)"
            : "0 0 24px hsl(var(--destructive) / 0.2), 0 4px 20px hsl(var(--foreground) / 0.06)"
          : "0 4px 20px hsl(var(--foreground) / 0.06), 0 0 0 1px hsl(var(--foreground) / 0.03)",
        transition: "border 0.2s, box-shadow 0.2s",
      }}
    >
      {/* Attribute cells */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 8,
          padding: 12,
          background: "hsl(var(--muted) / 0.35)",
          borderBottom: "1px solid hsl(var(--border))",
        }}
      >
        {prospectCueCells(prospect).map((cell, ci) => (
          <GateCell
            key={`${cell.label}-${ci}`}
            label={cell.label}
            value={cell.value}
            accent={GATE_CELL_ACCENT[ci] ?? GATE_CELL_ACCENT[0]}
          />
        ))}
      </div>

      {legacyOrg ? (
        <div
          style={{
            padding: "8px 12px 10px",
            borderBottom: "1px solid hsl(var(--border))",
            background: "hsl(var(--muted) / 0.2)",
          }}
        >
          <div
            style={{
              fontFamily: fontApp,
              fontSize: "0.55rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "hsl(var(--muted-foreground))",
              marginBottom: 4,
            }}
          >
            Company context (extra — don&apos;t qualify on this alone)
          </div>
          <p
            style={{
              fontFamily: fontApp,
              fontSize: "0.72rem",
              lineHeight: 1.4,
              color: "hsl(var(--muted-foreground))",
              margin: 0,
            }}
          >
            {legacyOrg}
          </p>
        </div>
      ) : null}

      <div style={{ padding: "16px 16px 18px" }}>
        <div
          style={{
            fontFamily: fontApp,
            fontWeight: 800,
            fontSize: "1.15rem",
            color: "hsl(var(--foreground))",
            marginBottom: 13,
            letterSpacing: "0.02em",
          }}
        >
          {prospect.displayName}
        </div>

        {/* Feedback banner */}
        <AnimatePresence>
          {showFeedback && (
            <motion.div
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: "auto", marginBottom: 13 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.22 }}
              style={{
                padding: "11px 14px",
                borderRadius: 11,
                background: correct
                  ? "hsl(var(--success) / 0.14)"
                  : "hsl(var(--destructive) / 0.13)",
                border: `1px solid ${correct ? "hsl(var(--success) / 0.42)" : "hsl(var(--destructive) / 0.4)"}`,
                fontFamily: fontApp,
                fontSize: "0.8rem",
                fontWeight: 700,
                color: correct ? "hsl(var(--success))" : "hsl(var(--destructive))",
              }}
            >
              {correct
                ? "✓ Correct — pipeline protected."
                : `✕ Wrong. Should be ${prospect.correctVerdict === "qualify" ? "QUALIFIED" : "DISQUALIFIED"}.`}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Buttons */}
        <div style={{ display: "flex", gap: 10 }}>
          <button
            onClick={onDisqualify}
            disabled={disabled}
            onMouseEnter={() => setHoverD(true)}
            onMouseLeave={() => setHoverD(false)}
            style={{
              flex: 1,
              padding: "13px 14px",
              border: `1.5px solid ${
                disabled
                  ? "hsl(var(--border))"
                  : hoverD
                  ? "hsl(var(--destructive) / 0.8)"
                  : "hsl(var(--destructive) / 0.45)"
              }`,
              background: disabled
                ? "hsl(var(--muted))"
                : hoverD
                ? "hsl(var(--destructive) / 0.22)"
                : "hsl(var(--destructive) / 0.1)",
              color: disabled ? "hsl(var(--muted-foreground))" : "hsl(var(--destructive))",
              borderRadius: 11,
              fontFamily: fontApp,
              fontWeight: 800,
              fontSize: "0.84rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: disabled ? "not-allowed" : "pointer",
              opacity: disabled ? 0.55 : 1,
              outline: "none",
              boxShadow: hoverD && !disabled ? "0 0 14px hsl(var(--destructive) / 0.2)" : "none",
              transform: hoverD && !disabled ? "translateY(-1px)" : "none",
              transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s, transform 0.12s",
            }}
          >
            ✕ Disqualify
          </button>
          <button
            onClick={onQualify}
            disabled={disabled}
            onMouseEnter={() => setHoverQ(true)}
            onMouseLeave={() => setHoverQ(false)}
            style={{
              flex: 1,
              padding: "13px 14px",
              border: `1.5px solid ${
                disabled
                  ? "hsl(var(--border))"
                  : hoverQ
                  ? "hsl(var(--success) / 0.85)"
                  : "hsl(var(--success) / 0.5)"
              }`,
              background: disabled
                ? "hsl(var(--muted))"
                : hoverQ
                ? "hsl(var(--success) / 0.22)"
                : "hsl(var(--success) / 0.12)",
              color: disabled ? "hsl(var(--muted-foreground))" : "hsl(var(--success))",
              borderRadius: 11,
              fontFamily: fontApp,
              fontWeight: 800,
              fontSize: "0.84rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: disabled ? "not-allowed" : "pointer",
              opacity: disabled ? 0.55 : 1,
              outline: "none",
              boxShadow: hoverQ && !disabled ? "0 0 16px hsl(var(--success) / 0.28)" : "none",
              transform: hoverQ && !disabled ? "translateY(-1px)" : "none",
              transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s, transform 0.12s",
            }}
          >
            ✓ Qualify
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Gate cell ────────────────────────────────────────────────────────────────
function GateCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: { border: string; labelColor: string; glow: string };
}) {
  return (
    <div
      style={{
        background: `linear-gradient(145deg, ${accent.glow}, hsl(var(--card)))`,
        padding: "9px 11px",
        borderRadius: 10,
        border: `1px solid ${accent.border}`,
        boxShadow: "inset 0 1px 0 hsl(var(--foreground) / 0.03)",
      }}
    >
      <div
        style={{
          fontFamily: fontApp,
          fontSize: "0.58rem",
          color: accent.labelColor,
          letterSpacing: "0.09em",
          marginBottom: 4,
          fontWeight: 600,
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: fontApp,
          fontSize: "0.78rem",
          color: "hsl(var(--foreground))",
          lineHeight: 1.35,
          fontWeight: 600,
        }}
      >
        {value}
      </div>
    </div>
  );
}