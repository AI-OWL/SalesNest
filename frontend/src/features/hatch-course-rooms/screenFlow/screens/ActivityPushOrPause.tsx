"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Pause, Zap } from "lucide-react";
import type { PushOrPauseScreen, TensionLevel } from "../screenFlowTypes";
import { mockPushOrPausePayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const TENSION_ORDER: TensionLevel[] = ["low", "medium", "high", "critical"];

function tensionIndex(t: TensionLevel) {
  return TENSION_ORDER.indexOf(t);
}

/** Semicircle dial: needle angle 180° (low, left) → 0° (critical, right). */
function TensionDial({ level }: { level: TensionLevel }) {
  const idx = tensionIndex(level);
  const t = idx < 0 ? 0 : idx / (TENSION_ORDER.length - 1);
  /** Needle pivots at dial base; t=0 (calm) → left, t=1 (hot) → right. */
  const needleRotate = -90 + t * 180;
  const needleColor =
    level === "low" ? "hsl(var(--success))" :
    level === "medium" ? "hsl(var(--warning))" :
    "hsl(var(--destructive))";

  return (
    <div style={{ width: "100%", display: "flex", justifyContent: "center", padding: "4px 0 2px" }}>
      <div style={{ position: "relative", width: 200, height: 102 }}>
        <svg width="200" height="102" viewBox="0 0 200 102" style={{ overflow: "visible" }}>
          <defs>
            <linearGradient id="ppDial" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="hsl(var(--success))" stopOpacity="0.35" />
              <stop offset="35%" stopColor="hsl(var(--warning))" stopOpacity="0.4" />
              <stop offset="100%" stopColor="hsl(var(--destructive))" stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke="url(#ppDial)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke="hsl(var(--border))"
            strokeWidth="1"
            strokeOpacity="0.6"
          />
        </svg>
        <motion.div
          style={{
            position: "absolute",
            left: "50%",
            bottom: 0,
            width: 4,
            height: 56,
            marginLeft: -2,
            borderRadius: 2,
            background: needleColor,
            boxShadow: `0 0 12px ${needleColor}`,
            transformOrigin: "50% 100%",
          }}
          initial={false}
          animate={{ rotate: needleRotate }}
          transition={{ type: "spring", stiffness: 120, damping: 16 }}
        />
        <div style={{
          position: "absolute", left: 0, right: 0, bottom: -2,
          display: "flex", justifyContent: "space-between", padding: "0 8px",
          fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.12em", fontWeight: 700,
          color: "hsl(var(--muted-foreground))", textTransform: "uppercase",
        }}>
          <span>Calm</span>
          <span>Hot</span>
        </div>
      </div>
    </div>
  );
}

export interface ActivityPushOrPauseProps {
  screen: PushOrPauseScreen;
  onComplete: (passed?: boolean) => void;
}

export function ActivityPushOrPause({ screen, onComplete }: ActivityPushOrPauseProps) {
  const scenarios = useMemo(
    () => screen.payload?.scenarios?.length ? screen.payload.scenarios : mockPushOrPausePayload.scenarios!,
    [screen.payload?.scenarios],
  );

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<"push" | "pause" | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const endNotifiedRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!done) {
      endNotifiedRef.current = false;
      return;
    }
    if (endNotifiedRef.current) return;
    endNotifiedRef.current = true;
    const need = Math.max(1, Math.ceil(scenarios.length * 0.66));
    onComplete(correctCount >= need);
  }, [done, correctCount, scenarios.length, onComplete]);

  const s = scenarios[idx]!;
  const total = scenarios.length;
  const lastChoiceOk = picked != null && picked === s.correct;

  function later(ms: number, fn: () => void) {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
  }

  function choose(choice: "push" | "pause") {
    if (busy || done) return;
    setBusy(true);
    setPicked(choice);
    const ok = choice === s.correct;
    later(220, () => setShowFeedback(true));
    later(380, () => { if (ok) setCorrectCount(c => c + 1); });
    later(1500, () => {
      setShowFeedback(false);
      setPicked(null);
      setBusy(false);
      const next = idx + 1;
      if (next >= total) setDone(true);
      else {
        setIdx(next);
      }
    });
  }

  const accentTop =
    s.tension === "low" ? "hsl(var(--success))" :
    s.tension === "medium" ? "hsl(var(--warning))" :
    "hsl(var(--destructive))";

  return (
    <div style={{
      flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
      padding: "20px 18px 100px", width: "100%",
    }}>
      <div style={{ width: "100%", maxWidth: 480, display: "flex", flexDirection: "column", gap: 14 }}>

        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: fontApp, fontSize: "0.62rem", letterSpacing: "0.2em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            Push or pause · control room
          </div>
          <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", marginTop: 4 }}>
            Round <span style={{ color: "hsl(var(--foreground))", fontWeight: 700 }}>{done ? total : idx + 1}</span> / {total}
          </div>
        </div>

        <div style={{ height: 4, borderRadius: 99, background: "hsl(var(--muted) / 0.4)", overflow: "hidden" }}>
          <motion.div
            animate={{ width: `${((idx + (picked && !done ? 0.35 : 0)) / total) * 100}%` }}
            style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg, hsl(var(--hatch-flow-accent)), hsl(var(--hatch-flow-highlight)))" }}
          />
        </div>

        {!done && (
          <>
            <TensionDial level={s.tension} />

            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              style={{
                borderRadius: 18,
                border: "1px solid hsl(var(--border))",
                background: "linear-gradient(165deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.12) 100%)",
                overflow: "hidden",
                boxShadow: "0 10px 36px hsl(var(--foreground) / 0.06)",
              }}
            >
              <div style={{ height: 3, background: `linear-gradient(90deg, ${accentTop}, hsl(var(--muted) / 0.2))` }} />
              <div style={{ padding: "18px 20px 20px" }}>
                <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 10 }}>
                  Situation
                </div>
                <p style={{ margin: 0, fontFamily: fontApp, fontSize: "1.02rem", lineHeight: 1.6, fontWeight: 500, color: "hsl(var(--foreground))" }}>
                  {s.situation}
                </p>
              </div>
            </motion.div>

            <AnimatePresence>
              {showFeedback && picked && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  style={{ overflow: "hidden" }}
                >
                  <div style={{
                    borderRadius: 12,
                    border: `1px solid ${lastChoiceOk ? "hsl(var(--success) / 0.35)" : "hsl(var(--destructive) / 0.35)"}`,
                    background: lastChoiceOk ? "hsl(var(--success) / 0.08)" : "hsl(var(--destructive) / 0.07)",
                    padding: "12px 14px",
                  }}>
                    <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.72rem", letterSpacing: "0.1em", color: lastChoiceOk ? "hsl(var(--success))" : "hsl(var(--destructive))", textTransform: "uppercase", marginBottom: 6 }}>
                      {lastChoiceOk ? "Aligned" : "Mismatched"}
                    </div>
                    <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.82rem", lineHeight: 1.55, color: "hsl(var(--foreground) / 0.9)" }}>{s.feedback}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <motion.button
                type="button"
                disabled={busy}
                whileHover={!busy ? { scale: 1.02 } : {}}
                whileTap={!busy ? { scale: 0.98 } : {}}
                onClick={() => choose("pause")}
                style={{
                  borderRadius: 16,
                  padding: "20px 16px",
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--muted) / 0.25)",
                  cursor: busy ? "not-allowed" : "pointer",
                  opacity: busy ? 0.55 : 1,
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
                }}
              >
                <Pause size={28} style={{ color: "hsl(var(--muted-foreground))" }} />
                <span style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "0.95rem", letterSpacing: "0.12em", color: "hsl(var(--foreground))" }}>PAUSE</span>
                <span style={{ fontFamily: fontApp, fontSize: "0.62rem", color: "hsl(var(--muted-foreground))", textAlign: "center", lineHeight: 1.4 }}>Back off · make space</span>
              </motion.button>
              <motion.button
                type="button"
                disabled={busy}
                whileHover={!busy ? { scale: 1.02 } : {}}
                whileTap={!busy ? { scale: 0.98 } : {}}
                onClick={() => choose("push")}
                style={{
                  borderRadius: 16,
                  padding: "20px 16px",
                  border: "1px solid hsl(var(--hatch-flow-accent) / 0.35)",
                  background: "hsl(var(--hatch-flow-accent) / 0.08)",
                  cursor: busy ? "not-allowed" : "pointer",
                  opacity: busy ? 0.55 : 1,
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
                }}
              >
                <Zap size={28} style={{ color: "hsl(var(--hatch-flow-accent))" }} />
                <span style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "0.95rem", letterSpacing: "0.12em", color: "hsl(var(--hatch-flow-accent))" }}>PUSH</span>
                <span style={{ fontFamily: fontApp, fontSize: "0.62rem", color: "hsl(var(--muted-foreground))", textAlign: "center", lineHeight: 1.4 }}>Advance · create urgency</span>
              </motion.button>
            </div>
          </>
        )}

        {done && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              borderRadius: 18,
              border: "1px solid hsl(var(--border))",
              background: "hsl(var(--card))",
              padding: "22px 18px",
              textAlign: "center",
            }}
          >
            <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.1rem", color: "hsl(var(--foreground))", marginBottom: 6 }}>
              {correctCount}/{total} correct
            </div>
            <div style={{ fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--muted-foreground))", marginBottom: 14 }}>
              {Math.round((correctCount / total) * 100)}% match rate
            </div>
            <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.82rem", lineHeight: 1.55, color: "hsl(var(--foreground) / 0.88)" }}>
              Push when the room gives you a clear lane. Pause when pressure or emotion says protect the relationship first.
            </p>
            <p style={{ margin: "14px 0 0", fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
              Use <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to move on.
            </p>
          </motion.div>
        )}

        {!done && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: fontApp, fontSize: "0.6rem", color: "hsl(var(--muted-foreground))", letterSpacing: "0.1em", textTransform: "uppercase", whiteSpace: "nowrap" }}>
              Run accuracy
            </span>
            <div style={{ flex: 1, height: 4, background: "hsl(var(--muted) / 0.35)", borderRadius: 99, overflow: "hidden" }}>
              <motion.div
                animate={{ width: idx > 0 ? `${Math.round((correctCount / idx) * 100)}%` : "0%" }}
                style={{ height: "100%", background: "linear-gradient(90deg, hsl(var(--hatch-flow-highlight)), hsl(var(--hatch-flow-accent)))", borderRadius: 99 }}
              />
            </div>
            <span style={{ fontFamily: fontApp, fontSize: "0.65rem", color: "hsl(var(--muted-foreground))", minWidth: 32 }}>
              {idx > 0 ? `${Math.round((correctCount / idx) * 100)}%` : "—"}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
