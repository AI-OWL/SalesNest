"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Disc3 } from "lucide-react";
import type { PersonalityJukeboxScreen } from "../screenFlowTypes";
import { mockPersonalityJukeboxPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

function EqualizerBars({ active }: { active: boolean }) {
  const heights = [10, 18, 8, 22, 14, 20, 12];
  return (
    <div style={{ display: "flex", gap: 3, height: 28, alignItems: "flex-end", justifyContent: "center" }}>
      {heights.map((h, i) => (
        <motion.div
          key={i}
          animate={
            active
              ? { height: [6 + (i % 3) * 4, h, 8 + i * 2, h * 0.6] }
              : { height: 6 }
          }
          transition={{ repeat: active ? Infinity : 0, duration: 0.35 + i * 0.04, ease: "easeInOut" }}
          style={{
            width: 4,
            borderRadius: 2,
            background: active ? "hsl(var(--primary))" : "hsl(var(--muted-foreground) / 0.35)",
            boxShadow: active ? "0 0 8px hsl(var(--primary) / 0.45)" : "none",
          }}
        />
      ))}
    </div>
  );
}

export interface ActivityPersonalityJukeboxProps {
  screen: PersonalityJukeboxScreen;
  onComplete: () => void;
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

  const r = rounds[roundIndex];
  const isLast = roundIndex >= rounds.length - 1;

  function lockIn() {
    if (!selectedId || locked) return;
    setLocked(true);
    setRevealed(true);
    if (selectedId === r.correctTrackId) setScore((s) => s + 1);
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
            maxWidth: 440,
            borderRadius: 20,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--card))",
            padding: "32px 28px",
            textAlign: "center",
            boxShadow: "0 12px 48px hsl(var(--foreground) / 0.1)",
          }}
        >
          <Disc3 size={40} style={{ color: "hsl(var(--primary))", marginBottom: 12 }} />
          <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "2rem", color: "hsl(var(--foreground))" }}>{score}/{rounds.length}</div>
          <div style={{ fontFamily: fontApp, fontSize: "0.72rem", letterSpacing: "0.14em", color: "hsl(var(--muted-foreground))", fontWeight: 700 }}>
            TRACKS LOCKED
          </div>
          <p style={{ fontFamily: fontApp, fontSize: "0.88rem", lineHeight: 1.6, color: "hsl(var(--muted-foreground))", marginTop: 16 }}>
            {score === rounds.length ? "You matched every vibe — keep listening for tempo, not just words." : "Replay missions and notice whether they want proof, pace, story, or safety."}
          </p>
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            onClick={onComplete}
            style={{
              marginTop: 24,
              width: "100%",
              padding: "14px",
              borderRadius: 12,
              border: "none",
              cursor: "pointer",
              fontFamily: fontApp,
              fontWeight: 800,
              fontSize: "0.9rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              background: "hsl(var(--primary))",
              color: "hsl(var(--primary-foreground))",
            }}
          >
            Continue
          </motion.button>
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
        padding: "20px 16px 100px",
        width: "100%",
        overflowY: "auto",
      }}
    >
      <div style={{ width: "100%", maxWidth: 560 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: fontApp, fontSize: "0.65rem", letterSpacing: "0.12em", fontWeight: 700, color: "hsl(var(--muted-foreground))" }}>
            PERSONALITY JUKEBOX
          </div>
          <div style={{ fontFamily: fontApp, fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--primary))" }}>
            Round {roundIndex + 1} / {rounds.length}
          </div>
        </div>
        <div style={{ height: 6, borderRadius: 99, background: "hsl(var(--muted) / 0.5)", overflow: "hidden", marginBottom: 18 }}>
          <motion.div
            initial={false}
            animate={{ width: `${((roundIndex + (revealed ? 1 : 0)) / rounds.length) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg, hsl(var(--primary)), hsl(var(--accent)))" }}
          />
        </div>

        <div
          style={{
            borderRadius: 16,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--card))",
            padding: "18px 18px 20px",
            marginBottom: 16,
            boxShadow: "0 8px 32px hsl(var(--foreground) / 0.07)",
          }}
        >
          <div style={{ fontFamily: fontApp, fontSize: "0.62rem", letterSpacing: "0.14em", color: "hsl(var(--destructive) / 0.85)", fontWeight: 700, marginBottom: 8 }}>
            PROSPECT CUE
          </div>
          <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.95rem", lineHeight: 1.55, color: "hsl(var(--foreground))", fontWeight: 600 }}>{r.scenario}</p>
        </div>

        <div style={{ fontFamily: fontApp, fontSize: "0.65rem", letterSpacing: "0.1em", color: "hsl(var(--muted-foreground))", fontWeight: 700, marginBottom: 10 }}>
          PICK A TRACK
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {r.tracks.map((t) => {
            const sel = selectedId === t.id;
            const wrongReveal = revealed && sel && t.id !== r.correctTrackId;
            const correctReveal = revealed && t.id === r.correctTrackId;
            const fadeWrong = revealed && t.id !== r.correctTrackId && !sel;
            return (
              <motion.button
                key={t.id}
                type="button"
                disabled={locked}
                onClick={() => !locked && setSelectedId((cur) => (cur === t.id ? null : t.id))}
                animate={{ opacity: fadeWrong ? 0.28 : 1, scale: correctReveal ? 1.02 : 1 }}
                whileTap={{ scale: locked ? 1 : 0.98 }}
                style={{
                  textAlign: "left",
                  padding: "14px 12px 12px",
                  borderRadius: 14,
                  border: correctReveal
                    ? "2px solid hsl(var(--success) / 0.55)"
                    : wrongReveal
                      ? "2px solid hsl(var(--destructive) / 0.45)"
                      : sel
                        ? "2px solid hsl(var(--primary) / 0.5)"
                        : "1px solid hsl(var(--border))",
                  background: correctReveal
                    ? "hsl(var(--success) / 0.1)"
                    : wrongReveal
                      ? "hsl(var(--destructive) / 0.08)"
                      : "hsl(var(--card))",
                  cursor: locked ? "default" : "pointer",
                  outline: "none",
                  boxShadow: sel && !revealed ? "0 0 0 1px hsl(var(--primary) / 0.2)" : "0 4px 16px hsl(var(--foreground) / 0.04)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <div>
                    <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.9rem", color: "hsl(var(--foreground))" }}>{t.name}</div>
                    <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.45, marginTop: 6 }}>
                      {t.vibe}
                    </div>
                    <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.08em", color: "hsl(var(--muted-foreground) / 0.8)", marginTop: 8 }}>
                      {t.personalityType.toUpperCase()}
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 12 }}>
                  <EqualizerBars active={sel || (revealed && (correctReveal || wrongReveal))} />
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
              onClick={lockIn}
              style={{
                marginTop: 16,
                width: "100%",
                padding: "13px",
                borderRadius: 12,
                border: "none",
                cursor: "pointer",
                fontFamily: fontApp,
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                fontSize: "0.82rem",
                background: "hsl(var(--foreground))",
                color: "hsl(var(--background))",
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
                marginTop: 18,
                padding: "16px 18px",
                borderRadius: 14,
                border: "1px solid hsl(var(--border-strong))",
                background: "linear-gradient(135deg, hsl(var(--muted) / 0.35) 0%, hsl(var(--card)) 100%)",
              }}
            >
              <div style={{ fontFamily: fontApp, fontSize: "0.62rem", letterSpacing: "0.12em", fontWeight: 700, color: "hsl(var(--primary))", marginBottom: 8 }}>
                WHY THIS TRACK
              </div>
              <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.88rem", lineHeight: 1.55, color: "hsl(var(--foreground) / 0.92)" }}>{r.feedback}</p>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                onClick={nextRound}
                style={{
                  marginTop: 16,
                  width: "100%",
                  padding: "12px",
                  borderRadius: 10,
                  border: "1px solid hsl(var(--border))",
                  cursor: "pointer",
                  fontFamily: fontApp,
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  background: "hsl(var(--primary) / 0.12)",
                  color: "hsl(var(--foreground))",
                }}
              >
                {isLast ? "See final score" : "Next round"}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
