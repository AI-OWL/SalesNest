"use client";

import { useMemo, useState, useEffect, useId } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, Quote, Anchor } from "lucide-react";
import type { IcebergDigScreen } from "../screenFlowTypes";
import { mockIcebergDigPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const LAYER_CONFIG = [
  { depth: "Below surface", color: "#5BA3D4", textColor: "#A8D8EE", bg: "hsl(208 55% 16%)" },
  { depth: "Deeper motive", color: "#3D7EB8", textColor: "#8BB8E8", bg: "hsl(212 60% 12%)" },
  { depth: "Bedrock truth", color: "#2A5F8F", textColor: "#7BA8D4", bg: "hsl(216 65% 9%)" },
];

const UNDERWATER_H = 268;

export interface ActivityIcebergDigProps {
  screen: IcebergDigScreen;
  onComplete: () => void;
  onWrong?: () => void;
}

export function ActivityIcebergDig({ screen, onComplete, onWrong }: ActivityIcebergDigProps) {
  const uid = useId().replace(/:/g, "");

  const data = useMemo(
    () => ({
      initialSurface: screen.payload?.initialSurface ?? mockIcebergDigPayload.initialSurface!,
      rounds: screen.payload?.rounds?.length ? screen.payload.rounds! : mockIcebergDigPayload.rounds!,
    }),
    [screen.payload?.initialSurface, screen.payload?.rounds],
  );

  const [depth, setDepth] = useState(0);
  const [surfaceText, setSurfaceText] = useState(data.initialSurface);
  const [revealedLayers, setRevealedLayers] = useState<{ text: string; cfg: (typeof LAYER_CONFIG)[0] }[]>([]);
  const [frozen, setFrozen] = useState(false);
  const [wrongLetter, setWrongLetter] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);

  const round = data.rounds[depth];
  const totalLayers = data.rounds.length;

  useEffect(() => {
    setSurfaceText(data.initialSurface);
    setRevealedLayers([]);
    setDepth(0);
    setFrozen(false);
    setWrongLetter(null);
    setComplete(false);
  }, [data.initialSurface, data.rounds]);

  function pickProbe(letter: string, correct: boolean) {
    if (frozen || complete || !round) return;
    if (!correct) {
      setWrongLetter(letter);
      setFrozen(true);
      onWrong?.();
      window.setTimeout(() => {
        setFrozen(false);
        setWrongLetter(null);
      }, 1800);
      return;
    }
    const cfg = LAYER_CONFIG[depth] ?? LAYER_CONFIG[LAYER_CONFIG.length - 1];
    setRevealedLayers((p) => [...p, { text: round.revealedLayerText, cfg }]);
    setSurfaceText(round.nextSurfaceText);
    if (depth >= data.rounds.length - 1) {
      setComplete(true);
    } else {
      setDepth((d) => d + 1);
    }
  }

  const revealProgress = revealedLayers.length / Math.max(totalLayers, 1);
  const scanLineTopPct = 6 + revealProgress * 78;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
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
      <div style={{ width: "100%", maxWidth: 520 }}>
        <div style={{ marginBottom: 18, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: "hsl(var(--primary) / 0.12)",
                border: "1px solid hsl(var(--primary) / 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Anchor size={18} style={{ color: "hsl(var(--primary))" }} />
            </div>
            <div>
              <div
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.5rem",
                  letterSpacing: "0.14em",
                  fontWeight: 800,
                  color: "hsl(var(--muted-foreground))",
                  textTransform: "uppercase",
                }}
              >
                Iceberg dig
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "1.02rem", fontWeight: 700, color: "hsl(var(--foreground))" }}>
                Peel back each layer
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
            {Array.from({ length: totalLayers }, (_, i) => {
              const done = i < revealedLayers.length;
              const active = !complete && i === depth;
              const c = LAYER_CONFIG[i];
              return (
                <motion.div
                  key={i}
                  animate={{ scale: done || active ? 1 : 0.85, opacity: done ? 1 : active ? 0.9 : 0.25 }}
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: done ? c?.color ?? "#5BA3D4" : active ? c?.color ?? "#5BA3D4" : "hsl(var(--muted-foreground))",
                    boxShadow: done ? `0 0 10px ${c?.color ?? "#5BA3D4"}66` : "none",
                  }}
                />
              );
            })}
          </div>
        </div>

        <motion.div
          key={surfaceText}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            marginBottom: 14,
            padding: "16px 16px 16px 20px",
            borderRadius: 18,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--card))",
            boxShadow: "0 8px 28px hsl(var(--foreground) / 0.05)",
            position: "relative",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 10,
              bottom: 10,
              width: 4,
              borderRadius: "0 4px 4px 0",
              background: "linear-gradient(180deg, hsl(var(--primary)), hsl(var(--primary) / 0.35))",
            }}
          />
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, paddingLeft: 8 }}>
            <Quote size={13} style={{ color: "hsl(var(--primary))" }} />
            <span
              style={{
                fontFamily: fontApp,
                fontSize: "0.52rem",
                letterSpacing: "0.12em",
                fontWeight: 800,
                color: "hsl(var(--muted-foreground))",
                textTransform: "uppercase",
              }}
            >
              What they&apos;re saying
            </span>
          </div>
          <p
            style={{
              margin: 0,
              paddingLeft: 8,
              fontFamily: fontApp,
              fontSize: "0.94rem",
              lineHeight: 1.6,
              fontWeight: 600,
              color: "hsl(var(--foreground))",
            }}
          >
            {surfaceText}
          </p>
        </motion.div>

        {/* Scene: tip + waterline + fixed underwater viewport */}
        <div
          style={{
            borderRadius: 22,
            overflow: "hidden",
            border: "1px solid hsl(var(--border))",
            marginBottom: 18,
            boxShadow: "0 20px 50px hsl(215 50% 8% / 0.35)",
          }}
        >
          <div
            style={{
              background: "linear-gradient(180deg, hsl(210 28% 92%) 0%, hsl(205 32% 86%) 100%)",
              padding: "16px 16px 0",
              position: "relative",
            }}
          >
            <div style={{ display: "flex", justifyContent: "center" }}>
              <motion.div
                animate={{ opacity: 0.85 + revealProgress * 0.15 }}
                style={{
                  width: "58%",
                  height: 72,
                  background: "linear-gradient(180deg, hsl(210 22% 98%) 0%, hsl(210 26% 88%) 100%)",
                  clipPath: "polygon(22% 0%, 78% 0%, 100% 100%, 0% 100%)",
                  border: "1px solid hsl(210 18% 80%)",
                  boxShadow: "inset -6px 0 14px hsl(215 25% 78% / 0.35)",
                  position: "relative",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: "18%",
                    left: "22%",
                    width: "28%",
                    height: "38%",
                    background: "hsl(210 45% 99% / 0.55)",
                    clipPath: "polygon(10% 0%, 90% 15%, 75% 100%, 0% 85%)",
                  }}
                />
              </motion.div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 0 8px" }}>
              <div style={{ flex: 1, height: 1, background: "hsl(200 55% 62% / 0.45)" }} />
              <span
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.48rem",
                  letterSpacing: "0.2em",
                  fontWeight: 800,
                  color: "hsl(200 50% 48%)",
                  textTransform: "uppercase",
                }}
              >
                Waterline
              </span>
              <div style={{ flex: 1, height: 1, background: "hsl(200 55% 62% / 0.45)" }} />
            </div>
          </div>

          {/* Underwater: fixed height; clip opens downward as layers unlock */}
          <div
            style={{
              height: UNDERWATER_H,
              position: "relative",
              background: "linear-gradient(180deg, hsl(210 55% 18%) 0%, hsl(218 60% 8%) 100%)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `radial-gradient(ellipse 80% 50% at 50% 0%, hsl(200 70% 45% / ${0.08 + revealProgress * 0.12}) 0%, transparent 55%)`,
                pointerEvents: "none",
              }}
            />

            {/* Murky veil — shrinks as you go deeper */}
            <motion.div
              animate={{ opacity: 0.55 * (1 - revealProgress * 0.85) }}
              style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(180deg, hsl(215 45% 12% / 0.7) 0%, transparent 65%)",
                pointerEvents: "none",
                zIndex: 2,
              }}
            />

            {/* Submerged iceberg — grows downward from waterline */}
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 1 }}>
              <motion.div
                initial={false}
                animate={{
                  scaleY: 0.28 + revealProgress * 0.72,
                  opacity: 0.45 + revealProgress * 0.5,
                }}
                transition={{ type: "spring", stiffness: 120, damping: 18 }}
                style={{
                  width: "68%",
                  height: 140,
                  transformOrigin: "top center",
                  background: "linear-gradient(180deg, hsl(210 38% 32% / 0.9) 0%, hsl(220 55% 14% / 0.85) 100%)",
                  borderRadius: "0 0 48% 48%",
                  border: "1px solid hsl(210 35% 40% / 0.35)",
                  boxShadow: "inset 0 -20px 40px hsl(220 60% 6% / 0.5), 0 0 40px hsl(200 60% 40% / 0.08)",
                }}
              />
            </div>

            {/* Revealed insights: rise from below the clip */}
            <motion.div
              key={uid}
              style={{
                position: "absolute",
                left: 12,
                right: 12,
                bottom: 12,
                top: 12,
                zIndex: 4,
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-end",
                gap: 8,
                pointerEvents: "none",
              }}
            >
              <AnimatePresence initial={false}>
                {revealedLayers.map((layer, i) => (
                  <motion.div
                    key={`${i}-${layer.text.slice(0, 12)}`}
                    initial={{ opacity: 0, y: 56, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 26, mass: 0.85 }}
                    style={{
                      flexShrink: 0,
                      borderRadius: 14,
                      padding: "12px 14px",
                      background: layer.cfg.bg,
                      border: `1px solid ${layer.cfg.color}44`,
                      borderLeft: `4px solid ${layer.cfg.color}`,
                      boxShadow: `0 8px 28px hsl(220 70% 4% / 0.45), 0 0 0 1px ${layer.cfg.color}22 inset`,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: fontApp,
                        fontSize: "0.5rem",
                        letterSpacing: "0.12em",
                        fontWeight: 800,
                        textTransform: "uppercase",
                        color: layer.cfg.textColor,
                        marginBottom: 6,
                        opacity: 0.9,
                      }}
                    >
                      {layer.cfg.depth}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontFamily: fontApp,
                        fontSize: "0.84rem",
                        lineHeight: 1.55,
                        color: "hsl(210 25% 92%)",
                      }}
                    >
                      {layer.text}
                    </p>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>

            {/* Depth scan line — moves down with each reveal */}
            <motion.div
              animate={{ top: `${scanLineTopPct}%` }}
              transition={{ type: "spring", stiffness: 80, damping: 16 }}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                height: 2,
                zIndex: 3,
                background: "linear-gradient(90deg, transparent, hsl(190 80% 60% / 0.5), transparent)",
                boxShadow: "0 0 12px hsl(190 80% 55% / 0.35)",
                pointerEvents: "none",
              }}
            />

            {!complete && revealedLayers.length < totalLayers && (
              <div
                style={{
                  position: "absolute",
                  bottom: 14,
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 2,
                  fontFamily: fontApp,
                  fontSize: "0.62rem",
                  color: "hsl(205 35% 55% / 0.85)",
                  textAlign: "center",
                  maxWidth: 220,
                  lineHeight: 1.45,
                }}
              >
                {revealedLayers.length === 0
                  ? "Pick the right probe to see what is underneath."
                  : `${totalLayers - revealedLayers.length} more layer${totalLayers - revealedLayers.length > 1 ? "s" : ""} below.`}
              </div>
            )}
          </div>
        </div>

        <AnimatePresence>
          {wrongLetter && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              style={{
                marginBottom: 12,
                padding: "12px 14px",
                borderRadius: 12,
                background: "hsl(var(--destructive) / 0.08)",
                border: "1px solid hsl(var(--destructive) / 0.3)",
                fontFamily: fontApp,
                fontSize: "0.82rem",
                lineHeight: 1.5,
                color: "hsl(var(--destructive))",
              }}
            >
              Too shallow — try a more open, curiosity-led probe.
            </motion.div>
          )}
        </AnimatePresence>

        {!complete && round && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.52rem",
                letterSpacing: "0.12em",
                fontWeight: 800,
                color: "hsl(var(--muted-foreground))",
                textTransform: "uppercase",
                marginBottom: 10,
              }}
            >
              Choose a probe
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {round.probes.map((p) => {
                const isWrong = wrongLetter === p.letter;
                return (
                  <motion.button
                    key={p.letter}
                    type="button"
                    disabled={frozen}
                    onClick={() => pickProbe(p.letter, p.correct)}
                    animate={isWrong ? { x: [0, -6, 6, -4, 4, 0] } : {}}
                    transition={isWrong ? { duration: 0.4 } : undefined}
                    whileHover={!frozen ? { scale: 1.01 } : {}}
                    whileTap={!frozen ? { scale: 0.99 } : {}}
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      textAlign: "left",
                      padding: "14px 16px",
                      borderRadius: 14,
                      border: isWrong ? "1.5px solid hsl(var(--destructive) / 0.45)" : "1px solid hsl(var(--border))",
                      background: isWrong ? "hsl(var(--destructive) / 0.06)" : "hsl(var(--card))",
                      cursor: frozen ? "not-allowed" : "pointer",
                      outline: "none",
                      boxShadow: frozen || isWrong ? "none" : "0 4px 16px hsl(var(--foreground) / 0.04)",
                    }}
                  >
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        flexShrink: 0,
                        background: isWrong ? "hsl(var(--destructive) / 0.1)" : "hsl(var(--primary) / 0.1)",
                        border: `1px solid ${isWrong ? "hsl(var(--destructive) / 0.25)" : "hsl(var(--primary) / 0.2)"}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontFamily: fontApp,
                        fontWeight: 800,
                        fontSize: "0.85rem",
                        color: isWrong ? "hsl(var(--destructive))" : "hsl(var(--primary))",
                      }}
                    >
                      {p.letter}
                    </span>
                    <span style={{ flex: 1, fontFamily: fontApp, fontSize: "0.85rem", lineHeight: 1.45, color: "hsl(var(--foreground))" }}>
                      {p.text}
                    </span>
                    <ChevronRight size={16} style={{ flexShrink: 0, color: "hsl(var(--muted-foreground) / 0.45)" }} />
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {complete && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 200, damping: 22 }}
              style={{
                marginTop: 16,
                padding: "24px 20px",
                borderRadius: 20,
                textAlign: "center",
                border: "1px solid hsl(155 50% 42% / 0.35)",
                background: "hsl(155 50% 42% / 0.08)",
              }}
            >
              <div
                style={{
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1.12rem",
                  color: "hsl(var(--foreground))",
                  marginBottom: 8,
                }}
              >
                Full depth reached
              </div>
              <p
                style={{
                  margin: "0 0 20px",
                  fontFamily: fontApp,
                  fontSize: "0.84rem",
                  lineHeight: 1.65,
                  color: "hsl(var(--muted-foreground))",
                }}
              >
                You surfaced everything from the public line to what actually moves them.
              </p>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                onClick={onComplete}
                style={{
                  width: "100%",
                  padding: "14px",
                  borderRadius: 14,
                  border: "none",
                  cursor: "pointer",
                  fontFamily: fontApp,
                  fontWeight: 700,
                  fontSize: "0.88rem",
                  background: "hsl(155 50% 38%)",
                  color: "white",
                }}
              >
                Continue
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
