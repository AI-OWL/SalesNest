"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CircleDot, Headphones, Target, EyeOff, Ghost, Radio } from "lucide-react";
import type { WireTapScreen, WireTapLine } from "../screenFlowTypes";
import { mockWireTapPayload, mockWireTapSignalWindowSec } from "../screenFlowMockData";

const fontApp = "var(--font-app)";
const WINDOW_SEC = mockWireTapSignalWindowSec;

// Animated waveform bars
function WaveformBars({ progress, isLive }: { progress: number; isLive: boolean }) {
  const bars = 32;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 36, padding: "0 2px" }}>
      {Array.from({ length: bars }, (_, i) => {
        const pct = (i / bars) * 100;
        const played = pct <= progress;
        const isCurrent = Math.abs(pct - progress) < 5;
        const baseH = 5 + ((i * 13 + 7) % 22);
        return (
          <motion.div
            key={i}
            animate={played && isLive
              ? { height: [baseH * 0.3, baseH, baseH * 0.5, baseH * 0.8] }
              : { height: played ? baseH * 0.6 : 4 }
            }
            transition={{
              repeat: played && isLive ? Infinity : 0,
              duration: 0.3 + (i % 7) * 0.04,
              ease: "easeInOut",
            }}
            style={{
              flex: 1, minWidth: 2, borderRadius: 2,
              background: played
                ? isCurrent
                  ? "hsl(var(--destructive))"
                  : `linear-gradient(180deg, hsl(var(--destructive) / 0.9), hsl(var(--destructive) / 0.5))`
                : "hsl(var(--muted-foreground) / 0.15)",
              boxShadow: isCurrent ? "0 0 8px hsl(var(--destructive) / 0.6)" : "none",
            }}
          />
        );
      })}
    </div>
  );
}

type TapRecord = { t: number; id: string };
type MarkerKind = "hit" | "miss" | "phantom";

export interface ActivityWireTapProps {
  screen: WireTapScreen;
  onComplete: () => void;
}

export function ActivityWireTap({ screen, onComplete }: ActivityWireTapProps) {
  const prospectName = screen.payload?.prospectName ?? mockWireTapPayload.prospectName!;
  const prospectRole = screen.payload?.prospectRole ?? mockWireTapPayload.prospectRole!;
  const signalBrief = screen.payload?.signalBrief ?? mockWireTapPayload.signalBrief!;
  const totalDuration = screen.payload?.totalDuration ?? mockWireTapPayload.totalDuration!;
  const lines = screen.payload?.lines?.length ? screen.payload.lines! : mockWireTapPayload.lines!;
  const signals = screen.payload?.signals?.length ? screen.payload.signals! : mockWireTapPayload.signals!;

  const [phase, setPhase] = useState<"brief" | "live" | "results">("brief");
  const [elapsed, setElapsed] = useState(0);
  const [visibleLines, setVisibleLines] = useState<WireTapLine[]>([]);
  const tapsRef = useRef<TapRecord[]>([]);
  const [tapCount, setTapCount] = useState(0);
  const [tapFlash, setTapFlash] = useState(false);
  const tickRef = useRef<number | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  const stopPlayback = useCallback(() => {
    if (tickRef.current != null) { window.clearInterval(tickRef.current); tickRef.current = null; }
  }, []);

  useEffect(() => { return () => stopPlayback(); }, [stopPlayback]);

  // Auto-scroll transcript
  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [visibleLines]);

  const startCall = () => {
    setPhase("live");
    setElapsed(0);
    setVisibleLines([]);
    tapsRef.current = [];
    setTapCount(0);
    stopPlayback();
    const start = Date.now();
    tickRef.current = window.setInterval(() => {
      const e = (Date.now() - start) / 1000;
      setElapsed(Math.min(e, totalDuration));
      setVisibleLines(lines.filter((l) => l.t <= e));
      if (e >= totalDuration) { stopPlayback(); setPhase("results"); }
    }, 80);
  };

  const tap = () => {
    if (phase !== "live") return;
    tapsRef.current.push({ t: elapsed, id: `tap-${Date.now()}` });
    setTapCount(tapsRef.current.length);
    setTapFlash(true);
    window.setTimeout(() => setTapFlash(false), 300);
  };

  const analysis = useMemo(() => {
    if (phase !== "results") return { hits: 0, missed: signals.length, phantom: 0, score: 0, verdict: "Blindspot" as const, markers: [] as Array<{ t: number; kind: MarkerKind; label: string; id: string }>, hitSignalIds: new Set<string>() };
    const taps = tapsRef.current;
    const hitSignalIds = new Set<string>();
    const usedTaps = new Set<number>();
    for (const tapRec of taps) {
      for (let si = 0; si < signals.length; si++) {
        const sig = signals[si]!;
        if (!hitSignalIds.has(sig.id) && Math.abs(tapRec.t - sig.t) <= WINDOW_SEC) {
          const tapIdx = taps.indexOf(tapRec);
          if (!usedTaps.has(tapIdx)) { hitSignalIds.add(sig.id); usedTaps.add(tapIdx); break; }
        }
      }
    }
    const phantomTaps = taps.filter((_, i) => !usedTaps.has(i));
    const hits = hitSignalIds.size;
    const score = hits - phantomTaps.length;
    const verdict = hits === signals.length && phantomTaps.length === 0 ? "Elite" : hits >= Math.ceil(signals.length * 0.5) && phantomTaps.length <= 1 ? "Partial" : "Blindspot";
    const markers: Array<{ t: number; kind: MarkerKind; label: string; id: string }> = [
      ...signals.map(sig => ({ t: sig.t, kind: (hitSignalIds.has(sig.id) ? "hit" : "miss") as MarkerKind, label: sig.label, id: sig.id })),
      ...phantomTaps.map(pt => ({ t: pt.t, kind: "phantom" as MarkerKind, label: "Phantom tap", id: pt.id })),
    ].sort((a, b) => a.t - b.t);
    return { hits, missed: signals.length - hits, phantom: phantomTaps.length, score, verdict, markers, hitSignalIds };
  }, [phase, signals]);

  const [selectedMarker, setSelectedMarker] = useState<string | null>(null);
  const selected = analysis.markers.find((m) => m.id === selectedMarker);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(elapsed % 60)).padStart(2, "0");
  const wavePct = Math.min(100, (elapsed / totalDuration) * 100);

  /* ── BRIEF ── */
  if (phase === "brief") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          flex: 1, padding: "24px 16px 100px",
          width: "100%", maxWidth: 520, margin: "0 auto",
          background: "radial-gradient(ellipse 90% 50% at 50% -5%, hsl(var(--destructive) / 0.08), transparent 55%)",
        }}
      >
        <div style={{
          borderRadius: 24, overflow: "hidden",
          border: "1px solid hsl(var(--border))",
          boxShadow: "0 24px 60px hsl(var(--foreground) / 0.08), inset 0 1px 0 hsl(var(--foreground) / 0.06)",
          background: "hsl(var(--card))",
        }}>
          {/* Red header stripe */}
          <div style={{
            padding: "22px 22px 18px",
            background: "linear-gradient(135deg, hsl(var(--destructive) / 0.12) 0%, transparent 70%)",
            borderBottom: "1px solid hsl(var(--border))",
            display: "flex", alignItems: "center", gap: 16,
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: 18, flexShrink: 0,
              background: "linear-gradient(145deg, hsl(var(--destructive) / 0.25), hsl(var(--destructive) / 0.08))",
              border: "1px solid hsl(var(--destructive) / 0.3)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 24px hsl(var(--destructive) / 0.2)",
            }}>
              <Headphones size={28} style={{ color: "hsl(var(--destructive))" }} />
            </div>
            <div>
              <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.15rem", letterSpacing: "0.02em", color: "hsl(var(--foreground))" }}>
                Wire Tap
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "0.65rem", letterSpacing: "0.12em", color: "hsl(var(--muted-foreground))", marginTop: 5, textTransform: "uppercase" }}>
                Classified intercept · Live transcript
              </div>
            </div>
          </div>

          <div style={{ padding: "22px" }}>
            {/* Prospect row */}
            <div style={{
              display: "flex", alignItems: "center", gap: 14, marginBottom: 18,
              padding: "14px 16px", borderRadius: 14,
              background: "hsl(var(--muted) / 0.2)",
              border: "1px solid hsl(var(--border))",
            }}>
              <div style={{
                width: 48, height: 48, borderRadius: "50%", flexShrink: 0,
                background: "linear-gradient(135deg, hsl(var(--primary) / 0.3), hsl(var(--accent) / 0.15))",
                border: "2px solid hsl(var(--border))",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: fontApp, fontWeight: 900, fontSize: "1.1rem", color: "hsl(var(--primary))",
              }}>
                {prospectName.charAt(0)}
              </div>
              <div>
                <div style={{ fontFamily: fontApp, fontSize: "1rem", fontWeight: 800, color: "hsl(var(--foreground))" }}>{prospectName}</div>
                <div style={{ fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--muted-foreground))", marginTop: 3 }}>{prospectRole}</div>
              </div>
            </div>

            {/* Mission brief */}
            <div style={{
              padding: "14px 16px", borderRadius: 13,
              background: "hsl(var(--muted) / 0.15)",
              border: "1px solid hsl(var(--border))",
              marginBottom: 16,
            }}>
              <div style={{ fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.16em", fontWeight: 800, color: "hsl(var(--destructive))", marginBottom: 8, textTransform: "uppercase" }}>
                Mission
              </div>
              <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.88rem", lineHeight: 1.65, color: "hsl(var(--foreground) / 0.9)" }}>{signalBrief}</p>
            </div>

            {/* Mechanic note */}
            <div style={{
              padding: "10px 14px", borderRadius: 10,
              background: "hsl(var(--primary) / 0.06)",
              border: "1px solid hsl(var(--primary) / 0.15)",
              marginBottom: 20,
            }}>
              <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.76rem", lineHeight: 1.55, color: "hsl(var(--muted-foreground))" }}>
                <strong style={{ color: "hsl(var(--foreground))" }}>How it works:</strong> The call plays in real time. Tap the button below the transcript every time you hear a signal. You have ±{WINDOW_SEC}s on each signal. Phantom taps (no signal nearby) reduce your score.
              </p>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.01, boxShadow: "0 14px 40px hsl(var(--destructive) / 0.3)" }}
              whileTap={{ scale: 0.98 }}
              onClick={startCall}
              style={{
                width: "100%", padding: "17px", borderRadius: 14, border: "none",
                cursor: "pointer", fontFamily: fontApp, fontWeight: 900,
                letterSpacing: "0.12em", fontSize: "0.85rem",
                background: "linear-gradient(135deg, hsl(var(--destructive)), hsl(var(--destructive) / 0.8))",
                color: "hsl(var(--destructive-foreground))",
                boxShadow: "0 8px 28px hsl(var(--destructive) / 0.25)",
              }}
            >
              INTERCEPT CALL
            </motion.button>
          </div>
        </div>
      </motion.div>
    );
  }

  /* ── LIVE ── */
  if (phase === "live") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          width: "100%",
          maxWidth: 520,
          margin: "0 auto",
          /* NO bottom padding — we'll control it inside */
          padding: "12px 14px 0",
          height: "100%",
          minHeight: 0,
        }}
      >
        {/* Recording header */}
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          padding: "10px 16px",
          borderRadius: 14, border: "1px solid hsl(var(--border))",
          background: "hsl(var(--card))",
          marginBottom: 10, flexShrink: 0,
          boxShadow: "0 4px 16px hsl(var(--foreground) / 0.05)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <motion.span
              animate={{ opacity: [1, 0.2, 1] }}
              transition={{ repeat: Infinity, duration: 1.0 }}
              style={{ width: 10, height: 10, borderRadius: "50%", background: "hsl(var(--destructive))", boxShadow: "0 0 10px hsl(var(--destructive) / 0.7)" }}
            />
            <span style={{ fontFamily: fontApp, fontSize: "0.7rem", fontWeight: 800, letterSpacing: "0.1em", color: "hsl(var(--destructive))" }}>REC</span>
            <span style={{ fontFamily: fontApp, fontSize: "0.62rem", color: "hsl(var(--muted-foreground))", paddingLeft: 8, borderLeft: "1px solid hsl(var(--border))" }}>
              Encrypted line
            </span>
          </div>
          <span style={{
            fontFamily: fontApp, fontVariantNumeric: "tabular-nums",
            fontWeight: 800, fontSize: "1.05rem", color: "hsl(var(--foreground))", letterSpacing: "0.06em",
          }}>
            {mm}:{ss}
          </span>
        </div>

        {/* Waveform + progress */}
        <div style={{
          borderRadius: 12, border: "1px solid hsl(var(--border))",
          overflow: "hidden", marginBottom: 10, background: "hsl(var(--card))", flexShrink: 0,
        }}>
          <div style={{ padding: "6px 10px 4px", background: "hsl(var(--muted) / 0.15)" }}>
            <WaveformBars progress={wavePct} isLive />
          </div>
          <div style={{ height: 3, background: "hsl(var(--muted) / 0.3)" }}>
            <motion.div style={{
              height: "100%", width: `${wavePct}%`,
              background: "linear-gradient(90deg, hsl(var(--destructive)), hsl(var(--destructive) / 0.6))",
              boxShadow: "2px 0 12px hsl(var(--destructive) / 0.4)",
            }} />
          </div>
        </div>

        {/* Transcript — scrollable, takes remaining space */}
        <div
          ref={feedRef}
          style={{
            flex: 1,
            overflowY: "auto",
            borderRadius: 16,
            border: "1px solid hsl(var(--border))",
            padding: "14px 12px",
            background: "linear-gradient(180deg, hsl(var(--card)) 0%, hsl(var(--muted) / 0.08) 100%)",
            marginBottom: 12,
            minHeight: 0,
          }}
        >
          <AnimatePresence initial={false}>
            {visibleLines.map((line, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: line.speaker === "rep" ? 12 : -12, filter: "blur(3px)" }}
                animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                transition={{ type: "spring", stiffness: 300, damping: 28 }}
                style={{
                  marginBottom: 10,
                  display: "flex",
                  justifyContent: line.speaker === "rep" ? "flex-end" : "flex-start",
                }}
              >
                <div style={{ position: "relative", maxWidth: "88%" }}>
                  {line.showSignalPulse && (
                    <motion.span
                      aria-hidden
                      animate={{ opacity: [0.2, 0.7, 0.2], scale: [1, 1.03, 1] }}
                      transition={{ repeat: Infinity, duration: 1.8 }}
                      style={{
                        position: "absolute", inset: -3, borderRadius: 16,
                        border: "1.5px solid hsl(var(--warning) / 0.5)",
                        pointerEvents: "none",
                      }}
                    />
                  )}
                  <div style={{
                    padding: "11px 14px", borderRadius: 14,
                    background: line.speaker === "rep"
                      ? "linear-gradient(145deg, hsl(var(--primary) / 0.22), hsl(var(--primary) / 0.1))"
                      : line.showSignalPulse
                        ? "linear-gradient(145deg, hsl(var(--warning) / 0.1), hsl(var(--muted) / 0.5))"
                        : "hsl(var(--muted) / 0.45)",
                    border: line.showSignalPulse
                      ? "1px solid hsl(var(--warning) / 0.3)"
                      : "1px solid hsl(var(--border))",
                    boxShadow: line.speaker === "rep" ? "0 3px 12px hsl(var(--primary) / 0.1)" : "0 2px 8px hsl(var(--foreground) / 0.04)",
                  }}>
                    <div style={{
                      fontSize: "0.5rem", letterSpacing: "0.12em", fontWeight: 800,
                      color: line.speaker === "rep" ? "hsl(var(--primary))" : line.showSignalPulse ? "hsl(var(--warning))" : "hsl(var(--muted-foreground))",
                      marginBottom: 5, fontFamily: fontApp, textTransform: "uppercase",
                    }}>
                      {line.speaker === "rep" ? "You" : "Prospect"}{line.showSignalPulse ? " ·  signal" : ""}
                    </div>
                    <div style={{ fontFamily: fontApp, fontSize: "0.85rem", lineHeight: 1.5, color: "hsl(var(--foreground))" }}>
                      {line.text}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* TAP button — fixed at bottom, BELOW transcript, not overlapping */}
        <div style={{
          flexShrink: 0,
          paddingBottom: 100,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: fontApp, fontSize: "0.7rem", color: "hsl(var(--muted-foreground))" }}>
              Signals logged:
            </span>
            <span style={{ fontFamily: fontApp, fontSize: "0.9rem", fontWeight: 800, color: tapCount > 0 ? "hsl(var(--destructive))" : "hsl(var(--muted-foreground))" }}>
              {tapCount}
            </span>
          </div>

          <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {/* Ripple rings */}
            <AnimatePresence>
              {tapFlash && (
                <motion.div
                  key={tapCount}
                  initial={{ scale: 0.9, opacity: 0.8 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  style={{
                    position: "absolute", width: 100, height: 100, borderRadius: "50%",
                    border: "3px solid hsl(var(--destructive) / 0.5)",
                    pointerEvents: "none",
                  }}
                />
              )}
            </AnimatePresence>

            {/* Outer glow ring */}
            <motion.div
              animate={{ scale: [1, 1.06, 1], opacity: [0.3, 0.6, 0.3] }}
              transition={{ repeat: Infinity, duration: 2 }}
              style={{
                position: "absolute", width: 120, height: 120, borderRadius: "50%",
                border: "1px solid hsl(var(--destructive) / 0.3)",
                pointerEvents: "none",
              }}
            />

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={tap}
              animate={tapFlash ? {
                boxShadow: ["0 0 0 0 hsl(var(--destructive) / 0.6)", "0 0 0 24px hsl(var(--destructive) / 0)"],
              } : {}}
              style={{
                width: 100, height: 100, borderRadius: "50%",
                border: "3px solid hsl(var(--destructive) / 0.5)",
                background: tapFlash
                  ? "radial-gradient(circle at 40% 35%, hsl(var(--destructive) / 0.6), hsl(var(--card)) 60%)"
                  : "radial-gradient(circle at 35% 30%, hsl(var(--destructive) / 0.3), hsl(var(--card)) 55%, hsl(var(--muted) / 0.3))",
                cursor: "pointer",
                fontFamily: fontApp, fontWeight: 900, letterSpacing: "0.12em",
                fontSize: "0.85rem", color: "hsl(var(--destructive))",
                boxShadow: "0 8px 32px hsl(var(--destructive) / 0.2), inset 0 2px 0 hsl(0 0% 100% / 0.08)",
                transition: "background 0.15s",
              }}
            >
              TAP
            </motion.button>
          </div>

          <p style={{
            fontFamily: fontApp, fontSize: "0.68rem", color: "hsl(var(--muted-foreground))",
            textAlign: "center", margin: 0,
          }}>
            Tap every time you hear a signal
          </p>
        </div>
      </motion.div>
    );
  }

  /* ── RESULTS ── */
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        flex: 1, padding: "16px 14px 100px",
        width: "100%", maxWidth: 540, margin: "0 auto", overflowY: "auto",
        background: "radial-gradient(ellipse 80% 50% at 50% 0%, hsl(var(--primary) / 0.06), transparent)",
      }}
    >
      {/* Title */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.35rem", color: "hsl(var(--foreground))", letterSpacing: "0.02em" }}>
          Intercept report
        </div>
        <p style={{ fontFamily: fontApp, fontSize: "0.82rem", color: "hsl(var(--muted-foreground))", margin: "4px 0 0" }}>
          Score <strong style={{ color: "hsl(var(--foreground))" }}>{analysis.score}</strong> — hits minus phantom taps
        </p>
      </div>

      {/* Stat cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 22 }}>
        {[
          { k: "Caught", v: analysis.hits, color: "hsl(var(--success))", Icon: Target },
          { k: "Missed", v: analysis.missed, color: "hsl(var(--warning))", Icon: EyeOff },
          { k: "Phantom", v: analysis.phantom, color: "hsl(var(--destructive))", Icon: Ghost },
        ].map((x) => (
          <div key={x.k} style={{
            borderRadius: 16, border: "1px solid hsl(var(--border))",
            padding: "16px 10px", textAlign: "center",
            background: "linear-gradient(160deg, hsl(var(--card)), hsl(var(--muted) / 0.2))",
            boxShadow: "0 4px 16px hsl(var(--foreground) / 0.04)",
          }}>
            <x.Icon size={18} style={{ color: x.color, margin: "0 auto 8px", display: "block" }} />
            <div style={{ fontFamily: fontApp, fontSize: "0.52rem", letterSpacing: "0.1em", fontWeight: 700, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
              {x.k}
            </div>
            <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.55rem", color: x.color, marginTop: 5 }}>{x.v}</div>
          </div>
        ))}
      </div>

      {/* Timeline */}
      <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", marginBottom: 10, textTransform: "uppercase" }}>
        Signal Timeline — tap a marker
      </div>
      <div style={{
        position: "relative", height: 56, borderRadius: 14,
        background: "hsl(var(--muted) / 0.3)",
        border: "1px solid hsl(var(--border))", marginBottom: 8,
        boxShadow: "inset 0 2px 8px hsl(var(--foreground) / 0.04)",
      }}>
        {/* Timeline spine */}
        <div style={{
          position: "absolute", left: 10, right: 10, top: "50%",
          height: 3, transform: "translateY(-50%)", borderRadius: 99,
          background: "hsl(var(--muted-foreground) / 0.2)",
        }} />
        {analysis.markers.map((m) => {
          const left = `${Math.min(96, Math.max(4, (m.t / totalDuration) * 100))}%`;
          const isSelected = selectedMarker === m.id;
          const color = m.kind === "hit" ? "hsl(var(--success))" : m.kind === "miss" ? "hsl(var(--warning))" : "hsl(var(--destructive))";
          return (
            <motion.button
              key={m.id}
              type="button"
              whileHover={{ scale: 1.2 }}
              onClick={() => setSelectedMarker(m.id === selectedMarker ? null : m.id)}
              style={{
                position: "absolute", left, top: "50%",
                transform: "translate(-50%, -50%)",
                width: isSelected ? 18 : 13, height: isSelected ? 18 : 13,
                borderRadius: m.kind === "phantom" ? 4 : "50%",
                background: color,
                border: isSelected ? "3px solid hsl(var(--background))" : "2px solid hsl(var(--background))",
                cursor: "pointer", padding: 0,
                boxShadow: isSelected ? `0 0 18px ${color}` : `0 2px 8px ${color}88`,
                zIndex: isSelected ? 2 : 1,
              }}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div style={{ display: "flex", gap: 16, marginBottom: 16, flexWrap: "wrap" }}>
        {[["hit", "hsl(var(--success))", "caught"], ["miss", "hsl(var(--warning))", "missed"], ["phantom", "hsl(var(--destructive))", "phantom"]].map(([k, c, lbl]) => (
          <span key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: fontApp, fontSize: "0.7rem", color: "hsl(var(--muted-foreground))" }}>
            <span style={{ width: 8, height: 8, borderRadius: k === "phantom" ? 2 : "50%", background: c }} />
            {lbl}
          </span>
        ))}
      </div>

      {/* Selected marker detail */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden", marginBottom: 18 }}
          >
            <div style={{
              padding: "14px 16px", borderRadius: 13,
              background: "hsl(var(--muted) / 0.3)", border: "1px solid hsl(var(--border))",
              fontFamily: fontApp,
            }}>
              <strong style={{ fontSize: "0.65rem", letterSpacing: "0.1em", color: "hsl(var(--foreground))", textTransform: "uppercase" }}>
                {selected.kind}
              </strong>
              <div style={{ fontSize: "0.86rem", lineHeight: 1.5, color: "hsl(var(--foreground) / 0.9)", marginTop: 6 }}>{selected.label}</div>
              <div style={{ fontSize: "0.7rem", color: "hsl(var(--muted-foreground))", marginTop: 5, fontVariantNumeric: "tabular-nums" }}>
                @ {selected.t.toFixed(1)}s on tape
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Verdict */}
      <div style={{
        borderRadius: 18, padding: "20px 18px",
        border: "1px solid hsl(var(--border))",
        background: "linear-gradient(135deg, hsl(var(--primary) / 0.1), hsl(var(--card)) 55%, hsl(var(--accent) / 0.06))",
        display: "flex", gap: 16, alignItems: "center",
        boxShadow: "0 8px 28px hsl(var(--primary) / 0.08)",
        marginBottom: 22,
      }}>
        <div style={{
          width: 52, height: 52, borderRadius: 14, flexShrink: 0,
          background: "hsl(var(--primary) / 0.15)",
          border: "1px solid hsl(var(--primary) / 0.25)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <CircleDot size={26} style={{ color: "hsl(var(--primary))" }} />
        </div>
        <div>
          <div style={{ fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.16em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            Verdict
          </div>
          <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.3rem", color: "hsl(var(--foreground))", marginTop: 4 }}>
            {analysis.verdict}
          </div>
          <div style={{ fontFamily: fontApp, fontSize: "0.82rem", color: "hsl(var(--muted-foreground))", marginTop: 6, lineHeight: 1.5 }}>
            {analysis.verdict === "Elite" && "Ear matched intent — surgical taps, zero noise."}
            {analysis.verdict === "Partial" && "You're reading some heat — watch price traps and polite filler."}
            {analysis.verdict === "Blindspot" && "Replay: separate pain signals from scheduling small talk."}
          </div>
        </div>
      </div>

      <motion.button
        type="button"
        whileHover={{ y: -2, boxShadow: "0 12px 32px hsl(var(--primary) / 0.25)" }}
        whileTap={{ scale: 0.98 }}
        onClick={onComplete}
        style={{
          width: "100%", padding: "15px", borderRadius: 14, border: "none",
          cursor: "pointer", fontFamily: fontApp, fontWeight: 800,
          fontSize: "0.9rem", letterSpacing: "0.04em",
          background: "linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.85))",
          color: "hsl(var(--primary-foreground))",
        }}
      >
        Continue
      </motion.button>
    </motion.div>
  );
}