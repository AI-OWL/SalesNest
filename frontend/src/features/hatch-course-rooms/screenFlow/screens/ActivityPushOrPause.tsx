"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { PushOrPauseScreen, TensionLevel } from "../screenFlowTypes";
import { mockPushOrPausePayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const TENSION_ORDER: TensionLevel[] = ["low", "medium", "high", "critical"];

function tensionIndex(t: TensionLevel) {
  return TENSION_ORDER.indexOf(t);
}

function TensionMeter({ level }: { level: TensionLevel }) {
  const idx = tensionIndex(level);
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: fontApp, fontSize: "0.62rem", letterSpacing: "0.1em", fontWeight: 700, color: "hsl(var(--muted-foreground))", marginBottom: 6 }}>
        <span>TENSION</span>
        <span style={{ color: "hsl(var(--foreground))" }}>{level.toUpperCase()}</span>
      </div>
      <div style={{ display: "flex", gap: 4, height: 10 }}>
        {TENSION_ORDER.map((_, i) => (
          <motion.div
            key={i}
            initial={false}
            animate={{
              background:
                i <= idx
                  ? i >= 3
                    ? "hsl(var(--destructive))"
                    : i >= 2
                      ? "hsl(var(--warning))"
                      : "hsl(var(--accent))"
                  : "hsl(var(--muted) / 0.4)",
              scale: i === idx ? [1, 1.08, 1] : 1,
            }}
            transition={{ duration: 0.35 }}
            style={{ flex: 1, borderRadius: 4, border: "1px solid hsl(var(--border))" }}
          />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontFamily: fontApp, fontSize: "0.55rem", color: "hsl(var(--muted-foreground))" }}>
        <span>Low</span>
        <span>Critical</span>
      </div>
    </div>
  );
}

export interface ActivityPushOrPauseProps {
  screen: PushOrPauseScreen;
  onComplete: () => void;
}

export function ActivityPushOrPause({ screen, onComplete }: ActivityPushOrPauseProps) {
  const scenarios = useMemo(
    () =>
      screen.payload?.scenarios?.length ? screen.payload.scenarios : mockPushOrPausePayload.scenarios!,
    [screen.payload?.scenarios],
  );

  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<"push" | "pause" | null>(null);
  const [pushCount, setPushCount] = useState(0);
  const [pauseCount, setPauseCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [showEnd, setShowEnd] = useState(false);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);

  const s = scenarios[i];

  function choose(choice: "push" | "pause") {
    if (picked) return;
    setPicked(choice);
    const ok = choice === s.correct;
    setFlash(ok ? "ok" : "bad");
    if (choice === "push") setPushCount((c) => c + 1);
    else setPauseCount((c) => c + 1);
    if (ok) setCorrectCount((c) => c + 1);
  }

  function next() {
    setFlash(null);
    if (i >= scenarios.length - 1) {
      setShowEnd(true);
      return;
    }
    setI((x) => x + 1);
    setPicked(null);
  }

  if (showEnd) {
    const acc = Math.round((correctCount / scenarios.length) * 100);
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ flex: 1, padding: "28px 18px 100px", width: "100%", maxWidth: 520, margin: "0 auto" }}>
        <h2 style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.35rem", margin: "0 0 6px", color: "hsl(var(--foreground))" }}>Instinct report</h2>
        <p style={{ fontFamily: fontApp, fontSize: "0.82rem", color: "hsl(var(--muted-foreground))", margin: "0 0 20px" }}>
          {correctCount}/{scenarios.length} right · {acc}% accuracy
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 20 }}>
          {[
            { label: "PUSH", val: pushCount },
            { label: "PAUSE", val: pauseCount },
            { label: "ACCURACY", val: `${acc}%` },
          ].map((x) => (
            <div key={x.label} style={{ borderRadius: 12, border: "1px solid hsl(var(--border))", padding: "12px 10px", textAlign: "center", background: "hsl(var(--card))" }}>
              <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.1em", color: "hsl(var(--muted-foreground))" }}>{x.label}</div>
              <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.25rem", color: "hsl(var(--foreground))", marginTop: 4 }}>{x.val}</div>
            </div>
          ))}
        </div>
        <p style={{ fontFamily: fontApp, fontSize: "0.86rem", lineHeight: 1.55, color: "hsl(var(--foreground) / 0.85)" }}>
          Push when heat is low or they hand you urgency. Pause when capacity or emotion says “not now” — then redesign the approach.
        </p>
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          onClick={onComplete}
          style={{
            marginTop: 22,
            width: "100%",
            padding: "14px",
            borderRadius: 12,
            border: "none",
            cursor: "pointer",
            fontFamily: fontApp,
            fontWeight: 800,
            background: "hsl(var(--primary))",
            color: "hsl(var(--primary-foreground))",
          }}
        >
          Continue
        </motion.button>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ flex: 1, padding: "16px 16px 100px", width: "100%", maxWidth: 540, margin: "0 auto" }}>
      <div style={{ fontFamily: fontApp, fontSize: "0.65rem", letterSpacing: "0.12em", fontWeight: 700, color: "hsl(var(--muted-foreground))", marginBottom: 10 }}>
        PUSH OR PAUSE · {i + 1}/{scenarios.length}
      </div>
      <div style={{ height: 8, borderRadius: 99, background: "hsl(var(--muted) / 0.45)", overflow: "hidden", marginBottom: 16 }}>
        <motion.div animate={{ width: `${((i + (picked ? 1 : 0)) / scenarios.length) * 100}%` }} style={{ height: "100%", background: "hsl(var(--primary))", borderRadius: 99 }} />
      </div>

      <TensionMeter level={s.tension} />

      <motion.div
        animate={
          flash === "ok"
            ? { boxShadow: ["0 0 0 0 hsl(var(--success) / 0)", "0 0 0 6px hsl(var(--success) / 0.25)", "0 0 0 0 hsl(var(--success) / 0)"] }
            : flash === "bad"
              ? { boxShadow: ["0 0 0 0 hsl(var(--destructive) / 0)", "0 0 0 6px hsl(var(--destructive) / 0.2)", "0 0 0 0 hsl(var(--destructive) / 0)"] }
              : {}
        }
        transition={{ duration: 0.45 }}
        style={{
          borderRadius: 16,
          border: "1px solid hsl(var(--border))",
          padding: "20px 18px",
          marginBottom: 16,
          background: "hsl(var(--card))",
        }}
      >
        <p style={{ margin: 0, fontFamily: fontApp, fontSize: "clamp(1rem, 3vw, 1.15rem)", lineHeight: 1.55, fontWeight: 600, color: "hsl(var(--foreground))" }}>{s.situation}</p>
      </motion.div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <motion.button
          type="button"
          disabled={picked !== null}
          whileHover={!picked ? { scale: 1.02 } : {}}
          onClick={() => choose("pause")}
          style={{
            padding: "18px 12px",
            borderRadius: 14,
            border: "2px solid hsl(var(--muted-foreground) / 0.35)",
            background: picked === "pause" ? "hsl(var(--muted) / 0.5)" : "hsl(var(--card))",
            cursor: picked ? "default" : "pointer",
            fontFamily: fontApp,
            fontWeight: 900,
            letterSpacing: "0.12em",
            fontSize: "0.95rem",
            color: "hsl(var(--foreground))",
          }}
        >
          PAUSE
        </motion.button>
        <motion.button
          type="button"
          disabled={picked !== null}
          whileHover={!picked ? { scale: 1.02 } : {}}
          onClick={() => choose("push")}
          style={{
            padding: "18px 12px",
            borderRadius: 14,
            border: "2px solid hsl(var(--primary) / 0.45)",
            background: picked === "push" ? "hsl(var(--primary) / 0.15)" : "hsl(var(--card))",
            cursor: picked ? "default" : "pointer",
            fontFamily: fontApp,
            fontWeight: 900,
            letterSpacing: "0.12em",
            fontSize: "0.95rem",
            color: "hsl(var(--primary))",
          }}
        >
          PUSH
        </motion.button>
      </div>

      <AnimatePresence>
        {picked && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 16, padding: "14px 16px", borderRadius: 14, border: "1px solid hsl(var(--border))", background: "hsl(var(--muted) / 0.25)" }}>
            <p style={{ margin: "0 0 12px", fontFamily: fontApp, fontSize: "0.86rem", lineHeight: 1.55, color: "hsl(var(--foreground))" }}>{s.feedback}</p>
            <button
              type="button"
              onClick={next}
              style={{
                width: "100%",
                padding: "11px",
                borderRadius: 10,
                border: "none",
                cursor: "pointer",
                fontFamily: fontApp,
                fontWeight: 700,
                background: "hsl(var(--foreground))",
                color: "hsl(var(--background))",
              }}
            >
              {i >= scenarios.length - 1 ? "See results" : "Next scenario"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
