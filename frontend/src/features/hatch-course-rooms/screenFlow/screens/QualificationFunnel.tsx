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
  onCorrect?: () => void;
}

const fontApp = "var(--font-app)";

type VerdictTheme = {
  color: string;
  border: string;
  bg: string;
  hoverGlow: string;
};

/** Qualify = theme blue; Disqualify = theme amber — matches Pitch Judge. */
const QUALIFY_THEME: VerdictTheme = {
  color: "var(--blue)",
  border: "var(--bb)",
  bg: "var(--bt)",
  hoverGlow: "0 0 20px color-mix(in oklab, var(--blue) 30%, transparent)",
};

const DISQUALIFY_THEME: VerdictTheme = {
  color: "var(--a)",
  border: "var(--ab)",
  bg: "var(--at)",
  hoverGlow: "0 0 20px color-mix(in oklab, var(--a) 28%, transparent)",
};

const INITIAL_SCORE = 100;
const SCORE_CORRECT = 10;
const SCORE_WRONG = -15;

const blockCardStyle: React.CSSProperties = {
  background: "var(--s1)",
  border: "1px solid var(--line2)",
  borderRadius: 20,
  overflow: "hidden",
  boxShadow:
    "0 8px 40px hsl(var(--foreground) / 0.08), 0 2px 12px color-mix(in oklab, var(--blue) 14%, transparent)",
  position: "relative",
};

/** Payload rows may omit new fields or still carry legacy company keys until re-saved. */
type ProspectCueSource = Partial<QualificationFunnelProspect> &
  Pick<QualificationFunnelProspect, "displayName" | "correctVerdict"> & {
    companySize?: string;
    techStack?: string;
    teamStructure?: string;
  };

/** Three person-first columns; falls back to legacy firmographic fields if person cues are empty. */
function prospectCueCells(p: ProspectCueSource): { label: string; value: string }[] {
  const need = (p.painOrGoal ?? "").trim();
  const buy = (p.styleCue ?? "").trim();
  const stake = (p.personalStake ?? "").trim();
  if (need || buy || stake) {
    return [
      { label: "Their need", value: need || "—" },
      { label: "How they buy", value: buy || "—" },
      { label: "What's at stake", value: stake || "—" },
    ];
  }
  return [
    { label: "Their need", value: (p.companySize ?? "").trim() || "—" },
    { label: "How they buy", value: (p.techStack ?? "").trim() || "—" },
    { label: "What's at stake", value: (p.teamStructure ?? "").trim() || "—" },
  ];
}

// ─── Flowing arrows animation ────────────────────────────────────────────────
function FlowingArrows() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
        paddingBottom: 8,
      }}
    >
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          animate={{ opacity: [0.25, 0.85, 0.25], y: [0, 4, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.28, ease: "easeInOut" }}
          style={{
            color: "hsl(var(--muted-foreground))",
            fontSize: "0.8rem",
            lineHeight: 1,
          }}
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
      ? "var(--blue)"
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
          border: "1px solid var(--line2)",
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
                ? "var(--blue)"
                : i === current
                ? "var(--blue)"
                : "hsl(var(--muted-foreground) / 0.35)",
            boxShadow:
              i === current ? "0 0 8px color-mix(in oklab, var(--blue) 70%, transparent)" : "none",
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
export function QualificationFunnel({ screen, onComplete, onWrong, onCorrect }: QualificationFunnelProps) {
  const { prospects = [], instruction, initialScore = INITIAL_SCORE } = screen.payload ?? {};
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(initialScore);
  const [verdict, setVerdict] = useState<"qualify" | "disqualify" | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const cardControls = useAnimation();

  const prospect = prospects[idx];
  /** Empty `prospects` must not count as "finished" — otherwise idx 0 >= 0 shows the pass screen immediately. */
  const hasProspects = prospects.length > 0;
  const done = hasProspects && idx >= prospects.length;
  const passed = done && score >= 85;

  useEffect(() => {
    if (done) onComplete(passed);
  }, [done, passed, onComplete]);

  async function handleVerdict(choice: "qualify" | "disqualify") {
    if (busy || !prospect) return;
    setBusy(true);
    setVerdict(choice);
    const right = choice === prospect.correctVerdict;
    setCorrect(right);
    setScore((s) => Math.max(0, s + (right ? SCORE_CORRECT : SCORE_WRONG)));

    if (!right) {
      onWrong?.();
      // shake on wrong
      await cardControls.start({
        x: [0, -10, 10, -8, 8, -4, 4, 0],
        transition: { duration: 0.45, ease: "easeInOut" },
      });
    } else {
      onCorrect?.();
      // subtle pulse on correct
      await cardControls.start({
        scale: [1, 1.025, 1],
        transition: { duration: 0.35 },
      });
    }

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
                border: `2px solid ${passed ? "hsl(var(--success) / 0.6)" : "hsl(var(--destructive) / 0.5)"}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.8rem",
                boxShadow: passed
                  ? "0 0 30px hsl(var(--success) / 0.3)"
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

  // ── No prospects (new block / empty content) ─────────────────────────────
  if (!hasProspects) {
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
        <div style={{ width: "100%", maxWidth: 440 }}>
          <div
            style={{
              ...blockCardStyle,
              padding: "32px 28px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontFamily: fontApp,
                fontWeight: 800,
                fontSize: "1.1rem",
                color: "hsl(var(--foreground))",
                marginBottom: 10,
              }}
            >
              No prospects in this block yet
            </div>
            <p
              style={{
                fontFamily: fontApp,
                fontSize: "0.88rem",
                color: "hsl(var(--muted-foreground))",
                lineHeight: 1.55,
                margin: 0,
              }}
            >
              Add at least one prospect (name plus their need, how they buy, and what&apos;s at stake) in the
              block editor, then save. Preview will show the qualification cards after content is saved.
            </p>
          </div>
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
      <div style={{ width: "100%", maxWidth: 980 }}>
        <div style={blockCardStyle}>
          {/* ── Header ── */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "20px 26px",
              borderBottom: "1px solid var(--line2)",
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
                    "linear-gradient(145deg, color-mix(in oklab, var(--blue) 26%, transparent), color-mix(in oklab, var(--blue) 10%, transparent))",
                  border: "1px solid color-mix(in oklab, var(--blue) 45%, var(--line2))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--blue)",
                  boxShadow: "0 2px 12px color-mix(in oklab, var(--blue) 20%, transparent)",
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
                {instruction && (
                  <p
                    style={{
                      fontFamily: fontApp,
                      fontSize: "0.76rem",
                      color: "hsl(var(--muted-foreground))",
                      marginTop: 3,
                      marginBottom: 0,
                      lineHeight: 1.4,
                    }}
                  >
                    {instruction}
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

            {/* Arrows + prospect card */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                minHeight: 420,
                justifyContent: "center",
              }}
            >
              <FlowingArrows />

              <div style={{ width: "100%", maxWidth: 760 }}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={idx}
                    initial={{ y: -36, opacity: 0, scale: 0.96 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    exit={{
                      y: 24,
                      opacity: 0,
                      scale: 0.98,
                      transition: { duration: 0.28, ease: "easeIn" },
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 120,
                      damping: 18,
                      mass: 0.85,
                    }}
                  >
                    <motion.div animate={cardControls}>
                      <ProspectCard
                        prospect={prospect}
                        verdict={verdict}
                        correct={correct}
                        onQualify={() => handleVerdict("qualify")}
                        onDisqualify={() => handleVerdict("disqualify")}
                        disabled={busy}
                      />
                    </motion.div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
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
  prospect: ProspectCueSource;
  verdict: "qualify" | "disqualify" | null;
  correct: boolean | null;
  onQualify: () => void;
  onDisqualify: () => void;
  disabled: boolean;
}) {
  const showFeedback = verdict !== null && correct !== null;

  function verdictButtonStyle(theme: VerdictTheme, disabled: boolean): React.CSSProperties {
    return {
      flex: 1,
      padding: "13px 14px",
      border: `1px solid ${disabled ? "var(--line2)" : theme.border}`,
      background: disabled ? "hsl(var(--muted))" : "var(--s1)",
      color: disabled ? "hsl(var(--muted-foreground))" : theme.color,
      borderRadius: 11,
      fontFamily: fontApp,
      fontWeight: 800,
      fontSize: "0.84rem",
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.55 : 1,
      outline: "none",
      transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s, transform 0.12s",
    };
  }

  function handleVerdictHover(
    e: React.MouseEvent<HTMLButtonElement>,
    theme: VerdictTheme,
    active: boolean
  ) {
    const btn = e.currentTarget;
    if (active) {
      btn.style.background = theme.bg;
      btn.style.borderColor = theme.color;
      btn.style.boxShadow = theme.hoverGlow;
      btn.style.transform = "translateY(-1px)";
    } else {
      btn.style.background = "var(--s1)";
      btn.style.borderColor = theme.border;
      btn.style.boxShadow = "none";
      btn.style.transform = "none";
    }
  }

  return (
    <div
      style={{
        width: "100%",
        background: "linear-gradient(180deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.25) 100%)",
        border: showFeedback
          ? `1.5px solid ${correct ? "hsl(var(--success) / 0.55)" : "hsl(var(--destructive) / 0.55)"}`
          : "1px solid var(--line2)",
        borderRadius: 16,
        overflow: "hidden",
        boxShadow: showFeedback
          ? correct
            ? "0 0 24px hsl(var(--success) / 0.2), 0 4px 20px hsl(var(--foreground) / 0.06)"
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
          padding: 14,
          background: "hsl(var(--muted) / 0.35)",
          borderBottom: "1px solid var(--line2)",
        }}
      >
        {prospectCueCells(prospect).map((cell) => (
          <GateCell key={cell.label} label={cell.label} value={cell.value} />
        ))}
      </div>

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
                  ? "hsl(var(--success) / 0.13)"
                  : "hsl(var(--destructive) / 0.13)",
                border: `1px solid ${correct ? "hsl(var(--success) / 0.4)" : "hsl(var(--destructive) / 0.4)"}`,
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
            style={verdictButtonStyle(DISQUALIFY_THEME, disabled)}
            onMouseEnter={(e) => !disabled && handleVerdictHover(e, DISQUALIFY_THEME, true)}
            onMouseLeave={(e) => handleVerdictHover(e, DISQUALIFY_THEME, false)}
          >
            ✕ Disqualify
          </button>
          <button
            onClick={onQualify}
            disabled={disabled}
            style={verdictButtonStyle(QUALIFY_THEME, disabled)}
            onMouseEnter={(e) => !disabled && handleVerdictHover(e, QUALIFY_THEME, true)}
            onMouseLeave={(e) => handleVerdictHover(e, QUALIFY_THEME, false)}
          >
            ✓ Qualify
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Gate cell ────────────────────────────────────────────────────────────────
function GateCell({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        background: "var(--s2)",
        padding: "9px 11px",
        borderRadius: 10,
        border: "1px solid var(--line2)",
        boxShadow: "inset 0 1px 0 hsl(var(--foreground) / 0.03)",
      }}
    >
      <div
        style={{
          fontFamily: fontApp,
          fontSize: "0.58rem",
          color: "hsl(var(--muted-foreground))",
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