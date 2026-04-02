"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Waves, CircleDot } from "lucide-react";
import type { IcebergDigScreen } from "../screenFlowTypes";
import { mockIcebergDigPayload } from "../screenFlowMockData";

const f = "var(--font-app)";

const LAYER_META = [
  { label: "Below surface", accentVar: "--sf-iceberg-layer1-accent", bgVar: "--sf-iceberg-layer1-bg" },
  { label: "Deeper motive", accentVar: "--sf-iceberg-layer2-accent", bgVar: "--sf-iceberg-layer2-bg" },
  { label: "Bedrock truth", accentVar: "--sf-iceberg-layer3-accent", bgVar: "--sf-iceberg-layer3-bg" },
] as const;

export interface ActivityIcebergDigProps {
  screen: IcebergDigScreen;
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
}

export function ActivityIcebergDig({ screen, onComplete, onWrong }: ActivityIcebergDigProps) {
  const data = useMemo(() => ({
    initialSurface: screen.payload?.initialSurface ?? mockIcebergDigPayload.initialSurface!,
    rounds: screen.payload?.rounds?.length ? screen.payload.rounds! : mockIcebergDigPayload.rounds!,
  }), [screen.payload?.initialSurface, screen.payload?.rounds]);

  const [depth,       setDepth]       = useState(0);
  const [surfaceText, setSurfaceText] = useState(data.initialSurface);
  const [layers,      setLayers]      = useState<{ text: string; cfg: (typeof LAYER_META)[number] }[]>([]);
  const [frozen,      setFrozen]      = useState(false);
  const [wrongMsg,    setWrongMsg]    = useState<string | null>(null);
  const [complete,    setComplete]    = useState(false);
  const completeNotifiedRef = useRef(false);

  const round = data.rounds[depth];
  const revealPct = layers.length / Math.max(data.rounds.length, 1);

  useEffect(() => {
    setSurfaceText(data.initialSurface);
    setLayers([]); setDepth(0);
    setFrozen(false); setWrongMsg(null); setComplete(false);
    completeNotifiedRef.current = false;
  }, [data.initialSurface, data.rounds]);

  useEffect(() => {
    if (!complete) {
      completeNotifiedRef.current = false;
      return;
    }
    if (completeNotifiedRef.current) return;
    completeNotifiedRef.current = true;
    onComplete(true);
  }, [complete, onComplete]);

  function pick(letter: string, correct: boolean) {
    if (frozen || complete || !round) return;
    if (!correct) {
      onWrong?.();
      setWrongMsg("That angle bounced off — try a more curious, open probe.");
      setFrozen(true);
      window.setTimeout(() => { setFrozen(false); setWrongMsg(null); }, 1700);
      return;
    }
    const cfg = LAYER_META[depth] ?? LAYER_META[LAYER_META.length - 1]!;
    setLayers(p => [...p, { text: round.revealedLayerText, cfg }]);
    setSurfaceText(round.nextSurfaceText);
    if (depth >= data.rounds.length - 1) setComplete(true);
    else setDepth(d => d + 1);
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "16px 16px 100px", width: "100%", overflowY: "auto" }}>
      <div style={{ width: "100%", maxWidth: 520 }}>

        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14, gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12,
              background: "hsl(var(--primary) / 0.1)", border: "1px solid hsl(var(--primary) / 0.22)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <Waves size={18} style={{ color: "hsl(var(--primary))" }} />
            </div>
            <div>
              <div style={{ fontFamily: f, fontSize: "0.48rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
                Iceberg Dig
              </div>
              <div style={{ fontFamily: f, fontSize: "0.92rem", fontWeight: 700, color: "hsl(var(--foreground))" }}>
                Sonar read · pick the probe that cuts deeper
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 12, alignItems: "stretch" }}>

          {/* Depth rail — vertical “sounding line” */}
          <div style={{
            width: 44, flexShrink: 0, borderRadius: 14,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--muted) / 0.2)",
            padding: "14px 0",
            display: "flex", flexDirection: "column", alignItems: "center",
          }}>
            {data.rounds.map((_, i) => {
              const done = i < layers.length;
              const active = !complete && i === depth;
              const meta = LAYER_META[i]!;
              return (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <motion.div
                    animate={{ scale: active ? 1.12 : 1 }}
                    style={{
                      width: 12, height: 12, borderRadius: "50%",
                      background: done ? `hsl(var(${meta.accentVar}))` : active ? "hsl(var(--primary))" : "hsl(var(--muted-foreground) / 0.25)",
                      boxShadow: done ? `0 0 10px hsl(var(${meta.accentVar}) / 0.45)` : active ? "0 0 8px hsl(var(--primary) / 0.35)" : "none",
                    }}
                  />
                  {i < data.rounds.length - 1 && (
                    <div style={{
                      width: 2, height: 22, margin: "4px 0", borderRadius: 1,
                      background: done ? `hsl(var(${meta.accentVar}) / 0.35)` : "hsl(var(--border))",
                    }} />
                  )}
                </div>
              );
            })}
          </div>

          {/* Scene */}
          <div style={{ flex: 1, minWidth: 0, borderRadius: 18, overflow: "hidden", border: "1px solid hsl(var(--border))", boxShadow: "0 14px 40px hsl(var(--sf-iceberg-scene-shadow) / 0.45)" }}>

            <div style={{ background: "linear-gradient(180deg, hsl(var(--sf-iceberg-sky-top)) 0%, hsl(var(--sf-iceberg-sky-bottom)) 100%)", padding: "12px 14px 0" }}>
              <div style={{ fontFamily: f, fontSize: "0.44rem", letterSpacing: "0.16em", fontWeight: 800, color: "hsl(var(--sf-iceberg-sky-label))", textTransform: "uppercase", marginBottom: 6 }}>
                Surface signal
              </div>
              <motion.p key={surfaceText} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                style={{ margin: "0 0 12px", fontFamily: f, fontSize: "0.88rem", lineHeight: 1.55, fontWeight: 600, color: "hsl(var(--sf-iceberg-surface-text))" }}>
                {surfaceText}
              </motion.p>
              <div style={{ display: "flex", justifyContent: "center", paddingBottom: 4 }}>
                <motion.div animate={{ opacity: 0.75 + revealPct * 0.25 }}
                  style={{
                    width: "46%", height: 48,
                    background: "linear-gradient(180deg, hsl(var(--sf-iceberg-tip-top)) 0%, hsl(var(--sf-iceberg-tip-bottom)) 100%)",
                    clipPath: "polygon(20% 0%, 80% 0%, 100% 100%, 0% 100%)",
                    border: "1px solid hsl(var(--sf-iceberg-tip-border))",
                  }} />
              </div>
            </div>

            <div style={{
              display: "flex", alignItems: "center", gap: 8,
              padding: "6px 14px",
              background: "linear-gradient(180deg, hsl(var(--sf-iceberg-waterline-bg-top)) 0%, hsl(var(--sf-iceberg-waterline-bg-bottom)) 100%)",
            }}>
              <div style={{ flex: 1, height: 1, background: "hsl(var(--sf-iceberg-waterline-rule) / 0.4)" }} />
              <span style={{ fontFamily: f, fontSize: "0.4rem", letterSpacing: "0.2em", fontWeight: 800, color: "hsl(var(--sf-iceberg-waterline-label))", textTransform: "uppercase" }}>Waterline</span>
              <div style={{ flex: 1, height: 1, background: "hsl(var(--sf-iceberg-waterline-rule) / 0.4)" }} />
            </div>

            <div style={{
              position: "relative",
              background: "linear-gradient(180deg, hsl(var(--sf-iceberg-ocean-top)) 0%, hsl(var(--sf-iceberg-ocean-bottom)) 100%)",
              padding: "12px 12px 14px", minHeight: 120, overflow: "hidden",
            }}>
              {/* Sonar pings */}
              <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.35 }}>
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    animate={{ scale: [1, 1.4, 1], opacity: [0.2, 0.05, 0.2] }}
                    transition={{ duration: 3.2, repeat: Infinity, delay: i * 0.9, ease: "easeInOut" }}
                    style={{
                      position: "absolute", left: "50%", top: "8%",
                      width: 120, height: 120, marginLeft: -60, marginTop: -20,
                      borderRadius: "50%",
                      border: "1px solid hsl(var(--sf-iceberg-scan) / 0.35)",
                    }}
                  />
                ))}
              </div>

              <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", gap: 8 }}>
                {layers.length === 0 && (
                  <div style={{ textAlign: "center", padding: "20px 8px", fontFamily: f, fontSize: "0.62rem", color: "hsl(var(--sf-iceberg-placeholder) / 0.75)", lineHeight: 1.5 }}>
                    Echo returns when you send the right probe.
                  </div>
                )}
                <AnimatePresence initial={false}>
                  {layers.map((layer, i) => (
                    <motion.div key={i}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ type: "spring", stiffness: 280, damping: 26 }}
                      style={{
                        borderRadius: 11, padding: "10px 12px",
                        background: `hsl(var(${layer.cfg.bgVar}) / 0.94)`,
                        border: `1px solid hsl(var(${layer.cfg.accentVar}) / 0.22)`,
                        borderLeft: `3px solid hsl(var(${layer.cfg.accentVar}))`,
                      }}>
                      <div style={{ fontFamily: f, fontSize: "0.44rem", letterSpacing: "0.12em", fontWeight: 800, textTransform: "uppercase", color: `hsl(var(${layer.cfg.accentVar}))`, marginBottom: 4 }}>
                        {layer.cfg.label}
                      </div>
                      <p style={{ margin: 0, fontFamily: f, fontSize: "0.8rem", lineHeight: 1.5, color: "hsl(var(--sf-iceberg-layer-text))" }}>{layer.text}</p>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {wrongMsg && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{ marginTop: 12, padding: "10px 14px", borderRadius: 12, background: "hsl(var(--destructive) / 0.08)", border: "1px solid hsl(var(--destructive) / 0.28)", fontFamily: f, fontSize: "0.8rem", color: "hsl(var(--destructive))" }}>
              {wrongMsg}
            </motion.div>
          )}
        </AnimatePresence>

        {!complete && round && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 18 }}>
            <div style={{ fontFamily: f, fontSize: "0.5rem", letterSpacing: "0.12em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 10 }}>
              Probes — tap one
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {round.probes.map(p => (
                <motion.button
                  key={p.letter}
                  type="button"
                  disabled={frozen}
                  whileHover={!frozen ? { scale: 1.01 } : {}}
                  whileTap={!frozen ? { scale: 0.99 } : {}}
                  onClick={() => pick(p.letter, p.correct)}
                  style={{
                    display: "flex", alignItems: "flex-start", gap: 12, textAlign: "left",
                    padding: "14px 16px", borderRadius: 14,
                    border: "1px solid hsl(var(--border))",
                    background: "hsl(var(--card))",
                    cursor: frozen ? "not-allowed" : "pointer", opacity: frozen ? 0.65 : 1,
                    boxShadow: "0 2px 12px hsl(var(--foreground) / 0.04)",
                  }}
                >
                  <span style={{
                    width: 32, height: 32, borderRadius: 10, flexShrink: 0,
                    background: "hsl(var(--primary) / 0.1)", border: "1px solid hsl(var(--primary) / 0.2)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: f, fontWeight: 800, fontSize: "0.85rem", color: "hsl(var(--primary))",
                  }}>
                    {p.letter}
                  </span>
                  <span style={{ flex: 1, fontFamily: f, fontSize: "0.84rem", lineHeight: 1.5, color: "hsl(var(--foreground))" }}>{p.text}</span>
                  <CircleDot size={16} style={{ flexShrink: 0, color: "hsl(var(--muted-foreground) / 0.35)", marginTop: 2 }} />
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {complete && (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              style={{ marginTop: 20, padding: "20px 18px", borderRadius: 16, textAlign: "center", border: "1px solid hsl(var(--success) / 0.3)", background: "hsl(var(--success) / 0.07)" }}>
              <div style={{ fontFamily: f, fontWeight: 800, fontSize: "1.05rem", color: "hsl(var(--foreground))", marginBottom: 6 }}>Full depth mapped</div>
              <p style={{ margin: 0, fontFamily: f, fontSize: "0.82rem", lineHeight: 1.6, color: "hsl(var(--muted-foreground))" }}>
                You traced the story from what they say in public to what actually drives them.
              </p>
              <p style={{ margin: "12px 0 0", fontFamily: f, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
                Tap <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to go on.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
