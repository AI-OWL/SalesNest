"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radio, Target, EyeOff, Ghost } from "lucide-react";
import type { WireTapScreen, WireTapLine } from "../screenFlowTypes";
import { mockWireTapPayload, mockWireTapSignalWindowSec } from "../screenFlowMockData";

const fontApp = "var(--font-app)";
const WINDOW_SEC = mockWireTapSignalWindowSec;

type TapRecord = { t: number; id: string };
type MarkerKind = "hit" | "miss" | "phantom";

export interface ActivityWireTapProps {
  screen: WireTapScreen;
  onComplete: () => void;
}

export function ActivityWireTap({ screen, onComplete }: ActivityWireTapProps) {
  const prospectName   = screen.payload?.prospectName   ?? mockWireTapPayload.prospectName!;
  const prospectRole   = screen.payload?.prospectRole   ?? mockWireTapPayload.prospectRole!;
  const signalBrief    = screen.payload?.signalBrief    ?? mockWireTapPayload.signalBrief!;
  const totalDuration  = screen.payload?.totalDuration  ?? mockWireTapPayload.totalDuration!;
  const lines          = screen.payload?.lines?.length  ? screen.payload.lines! : mockWireTapPayload.lines!;
  const signals        = screen.payload?.signals?.length ? screen.payload.signals! : mockWireTapPayload.signals!;

  const [phase,        setPhase]        = useState<"brief" | "live" | "results">("brief");
  const [elapsed,      setElapsed]      = useState(0);
  const [visibleLines, setVisibleLines] = useState<WireTapLine[]>([]);
  const [tapCount,     setTapCount]     = useState(0);
  const [tapFlash,     setTapFlash]     = useState(false);
  const [selMarker,    setSelMarker]    = useState<string | null>(null);
  const tapsRef  = useRef<TapRecord[]>([]);
  const tickRef  = useRef<number | null>(null);
  const feedRef  = useRef<HTMLDivElement>(null);

  const stopPlayback = useCallback(() => {
    if (tickRef.current != null) { window.clearInterval(tickRef.current); tickRef.current = null; }
  }, []);

  useEffect(() => () => stopPlayback(), [stopPlayback]);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [visibleLines]);

  function startCall() {
    setPhase("live");
    setElapsed(0);
    setVisibleLines([]);
    tapsRef.current = [];
    setTapCount(0);
    stopPlayback();
    const t0 = Date.now();
    tickRef.current = window.setInterval(() => {
      const e = (Date.now() - t0) / 1000;
      setElapsed(Math.min(e, totalDuration));
      setVisibleLines(lines.filter(l => l.t <= e));
      if (e >= totalDuration) { stopPlayback(); setPhase("results"); }
    }, 80);
  }

  function tap() {
    if (phase !== "live") return;
    tapsRef.current.push({ t: elapsed, id: `tap-${Date.now()}` });
    setTapCount(tapsRef.current.length);
    setTapFlash(true);
    window.setTimeout(() => setTapFlash(false), 250);
  }

  const analysis = useMemo(() => {
    if (phase !== "results") return { hits: 0, missed: signals.length, phantom: 0, score: 0, verdict: "Blindspot" as const, markers: [] as Array<{ t: number; kind: MarkerKind; label: string; id: string }> };
    const taps  = tapsRef.current;
    const hitIds   = new Set<string>();
    const usedTaps = new Set<number>();
    for (const tp of taps) {
      for (const sig of signals) {
        if (!hitIds.has(sig.id) && Math.abs(tp.t - sig.t) <= WINDOW_SEC) {
          const idx = taps.indexOf(tp);
          if (!usedTaps.has(idx)) { hitIds.add(sig.id); usedTaps.add(idx); break; }
        }
      }
    }
    const phantoms = taps.filter((_, i) => !usedTaps.has(i));
    const hits  = hitIds.size;
    const score = hits - phantoms.length;
    const verdict =
      hits === signals.length && phantoms.length === 0 ? "Elite" :
      hits >= Math.ceil(signals.length * 0.5) && phantoms.length <= 1 ? "Partial" : "Blindspot";
    const markers: Array<{ t: number; kind: MarkerKind; label: string; id: string }> = [
      ...signals.map(s => ({ t: s.t, kind: (hitIds.has(s.id) ? "hit" : "miss") as MarkerKind, label: s.label, id: s.id })),
      ...phantoms.map(p => ({ t: p.t, kind: "phantom" as MarkerKind, label: "Phantom tap", id: p.id })),
    ].sort((a, b) => a.t - b.t);
    return { hits, missed: signals.length - hits, phantom: phantoms.length, score, verdict, markers };
  }, [phase, signals]);

  const selected = analysis.markers.find(m => m.id === selMarker);
  const progress = Math.min(100, (elapsed / totalDuration) * 100);
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(elapsed % 60)).padStart(2, "0");

  // ── BRIEF SCREEN ──
  if (phase === "brief") return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ flex: 1, padding: "28px 20px 100px", maxWidth: 460, margin: "0 auto", width: "100%" }}
    >
      {/* Intel header */}
      <div style={{
        padding: "24px 22px",
        borderRadius: 20,
        border: "1px solid hsl(var(--border))",
        background: "hsl(var(--card))",
        marginBottom: 14,
        boxShadow: "0 16px 48px hsl(var(--foreground) / 0.06)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 20 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 14,
            background: "hsl(var(--primary) / 0.12)",
            border: "1px solid hsl(var(--primary) / 0.2)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Radio size={22} style={{ color: "hsl(var(--primary))" }} />
          </div>
          <div>
            <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.15rem", color: "hsl(var(--foreground))" }}>
              Wire Tap
            </div>
            <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>
              Listen cold — no spoilers. You&apos;ll see the debrief after.
            </div>
          </div>
        </div>

        {/* Prospect row */}
        <div style={{
          display: "flex", alignItems: "center", gap: 12,
          padding: "12px 14px", borderRadius: 14,
          background: "hsl(var(--muted) / 0.15)",
          border: "1px solid hsl(var(--border))",
          marginBottom: 16,
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: 12, flexShrink: 0,
            background: "hsl(var(--primary) / 0.15)",
            border: "1px solid hsl(var(--primary) / 0.2)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: fontApp, fontWeight: 800, fontSize: "1rem",
            color: "hsl(var(--primary))",
          }}>
            {prospectName.charAt(0)}
          </div>
          <div>
            <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem", color: "hsl(var(--foreground))" }}>
              {prospectName}
            </div>
            <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>
              {prospectRole}
            </div>
          </div>
        </div>

        {/* Mission — no signal count or labels */}
        <div style={{ marginBottom: 18 }}>
          <div style={{
            fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.14em",
            fontWeight: 800, color: "hsl(var(--muted-foreground))",
            textTransform: "uppercase", marginBottom: 8,
          }}>
            Mission
          </div>
          <p style={{
            margin: 0, fontFamily: fontApp, fontSize: "0.87rem",
            lineHeight: 1.65, color: "hsl(var(--foreground) / 0.9)",
          }}>
            {signalBrief}
          </p>
        </div>

        {/* Rules */}
        <div style={{
          padding: "12px 14px", borderRadius: 12,
          background: "hsl(var(--muted) / 0.1)",
          border: "1px solid hsl(var(--border))",
          display: "flex", flexDirection: "column", gap: 8,
        }}>
          {[
            "Playback runs in real time — no pausing.",
            "Tap when you hear something that sounds like real buying momentum, risk, or intent. The UI won’t hint at which lines matter.",
            "Phantom taps (marking when there’s nothing there) hurt your score — stay honest.",
          ].map((r, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div style={{
                width: 16, height: 16, borderRadius: 6, flexShrink: 0,
                background: "hsl(var(--primary) / 0.12)",
                border: "1px solid hsl(var(--primary) / 0.2)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: fontApp, fontWeight: 800, fontSize: "0.55rem",
                color: "hsl(var(--primary))",
                marginTop: 1,
              }}>
                {i + 1}
              </div>
              <span style={{ fontFamily: fontApp, fontSize: "0.78rem", lineHeight: 1.55, color: "hsl(var(--muted-foreground))" }}>
                {r}
              </span>
            </div>
          ))}
        </div>
      </div>

      <motion.button
        type="button"
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.98 }}
        onClick={startCall}
        style={{
          width: "100%", padding: "16px", borderRadius: 14, border: "none",
          cursor: "pointer", fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem",
          background: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))",
          boxShadow: "0 10px 32px hsl(var(--primary) / 0.28)",
        }}
      >
        Start playback
      </motion.button>
    </motion.div>
  );

  // ── LIVE SCREEN ──
  const TRANSCRIPT_H = 300;

  if (phase === "live") return (
    <div style={{
      flex: 1, display: "flex", flexDirection: "column",
      width: "100%", maxWidth: 460, margin: "0 auto",
      padding: "14px 16px 0",
      height: "100%", minHeight: 0, boxSizing: "border-box",
    }}>

      {/* Status bar */}
      <div style={{
        flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "12px 16px",
        borderRadius: 16,
        border: "1px solid hsl(var(--border))",
        background: "hsl(var(--card))",
        marginBottom: 10, gap: 12,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ repeat: Infinity, duration: 1.2 }}
            style={{ width: 8, height: 8, borderRadius: "50%", background: "hsl(var(--primary))", flexShrink: 0 }}
          />
          <div>
            <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.88rem", color: "hsl(var(--foreground))" }}>
              {prospectName}
            </div>
            <div style={{ fontFamily: fontApp, fontSize: "0.65rem", color: "hsl(var(--primary))", marginTop: 1 }}>
              Live replay
            </div>
          </div>
        </div>
        <div style={{
          fontFamily: fontApp, fontWeight: 800, fontSize: "1rem",
          color: "hsl(var(--foreground))", fontVariantNumeric: "tabular-nums",
          letterSpacing: "0.04em",
        }}>
          {mm}:{ss}
        </div>
      </div>

      {/* Progress track */}
      <div style={{
        flexShrink: 0, height: 4, borderRadius: 99,
        background: "hsl(var(--muted) / 0.3)",
        marginBottom: 10, overflow: "hidden",
      }}>
        <motion.div
          style={{ height: "100%", background: "hsl(var(--primary))", borderRadius: 99 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.08, ease: "linear" }}
        />
      </div>

      {/* Transcript — fixed height; older lines scroll up inside */}
      <div
        style={{
          flexShrink: 0,
          height: TRANSCRIPT_H,
          borderRadius: 16,
          border: "1px solid hsl(var(--border))",
          background: "hsl(var(--muted) / 0.06)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          marginBottom: 4,
        }}
      >
        <div
          style={{
            padding: "8px 12px",
            borderBottom: "1px solid hsl(var(--border))",
            fontFamily: fontApp,
            fontSize: "0.58rem",
            letterSpacing: "0.1em",
            fontWeight: 800,
            color: "hsl(var(--muted-foreground))",
            textTransform: "uppercase",
            flexShrink: 0,
            background: "hsl(var(--card) / 0.6)",
          }}
        >
          Transcript
        </div>
        <div
          ref={feedRef}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overflowX: "hidden",
            padding: "10px 10px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            WebkitOverflowScrolling: "touch",
          }}
        >
          <AnimatePresence initial={false}>
            {visibleLines.map((line, idx) => {
              const isProspect = line.speaker === "prospect";
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 400, damping: 34 }}
                  style={{ display: "flex", justifyContent: isProspect ? "flex-start" : "flex-end", flexShrink: 0 }}
                >
                  <div
                    style={{
                      maxWidth: "88%",
                      padding: "10px 13px",
                      borderRadius: isProspect ? "4px 14px 14px 14px" : "14px 4px 14px 14px",
                      fontFamily: fontApp,
                      fontSize: "0.82rem",
                      lineHeight: 1.5,
                      color: "hsl(var(--foreground))",
                      background: isProspect ? "hsl(var(--card))" : "hsl(var(--primary) / 0.11)",
                      border: "1px solid hsl(var(--border))",
                    }}
                  >
                    <div
                      style={{
                        fontFamily: fontApp,
                        fontSize: "0.55rem",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        color: "hsl(var(--muted-foreground))",
                        marginBottom: 4,
                      }}
                    >
                      {isProspect ? "Prospect" : "You"}
                    </div>
                    {line.text}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* Tap zone */}
      <div style={{
        flexShrink: 0,
        paddingBottom: 100,
        paddingTop: 12,
        display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
      }}>
        <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
          Marks: <span style={{ fontWeight: 800, color: "hsl(var(--foreground))" }}>{tapCount}</span>
        </div>

        <div style={{ position: "relative" }}>
          <AnimatePresence>
            {tapFlash && (
              <motion.div
                key={tapCount}
                initial={{ scale: 0.8, opacity: 0.6 }}
                animate={{ scale: 2.4, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                style={{
                  position: "absolute", inset: 0, borderRadius: "50%",
                  border: "2px solid hsl(var(--primary) / 0.4)",
                  pointerEvents: "none",
                }}
              />
            )}
          </AnimatePresence>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={tap}
            style={{
              width: 120, height: 120, borderRadius: "50%", border: "none",
              cursor: "pointer",
              background: tapFlash ? "hsl(var(--primary))" : "hsl(var(--primary) / 0.9)",
              color: "hsl(var(--primary-foreground))",
              display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 4,
              boxShadow: "0 12px 40px hsl(var(--primary) / 0.3)",
              transition: "background 0.1s",
            }}
          >
            <Radio size={28} strokeWidth={1.75} />
            <span style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.62rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
              Mark signal
            </span>
          </motion.button>
        </div>
      </div>
    </div>
  );

  // ── RESULTS SCREEN ──
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ flex: 1, padding: "24px 20px 100px", maxWidth: 480, margin: "0 auto", width: "100%", overflowY: "auto" }}
    >
      {/* Verdict card */}
      <div style={{
        padding: "22px 20px",
        borderRadius: 20,
        border: "1px solid hsl(var(--border))",
        background: "hsl(var(--card))",
        marginBottom: 16,
        boxShadow: "0 12px 40px hsl(var(--foreground) / 0.06)",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <div style={{
              fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.16em",
              fontWeight: 800, color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase", marginBottom: 6,
            }}>
              Debrief · {analysis.score} pts
            </div>
            <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.5rem", color: "hsl(var(--foreground))", lineHeight: 1 }}>
              {analysis.verdict}
            </div>
          </div>
          {/* Score circle */}
          <div style={{
            width: 56, height: 56, borderRadius: "50%",
            background:
              analysis.verdict === "Elite"     ? "hsl(var(--success) / 0.12)"    :
              analysis.verdict === "Partial"   ? "hsl(var(--warning) / 0.12)"    :
              "hsl(var(--destructive) / 0.12)",
            border: `2px solid ${
              analysis.verdict === "Elite"   ? "hsl(var(--success) / 0.35)" :
              analysis.verdict === "Partial" ? "hsl(var(--warning) / 0.35)" :
              "hsl(var(--destructive) / 0.35)"}`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: fontApp, fontWeight: 800, fontSize: "1.2rem",
            color:
              analysis.verdict === "Elite"   ? "hsl(var(--success))"    :
              analysis.verdict === "Partial" ? "hsl(var(--warning))"    :
              "hsl(var(--destructive))",
          }}>
            {analysis.score}
          </div>
        </div>

        {/* Stat pills */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {[
            { Icon: Target,  label: "Caught",  val: analysis.hits,    color: "hsl(var(--success))"    },
            { Icon: EyeOff,  label: "Missed",  val: analysis.missed,  color: "hsl(var(--warning))"    },
            { Icon: Ghost,   label: "Phantom", val: analysis.phantom, color: "hsl(var(--muted-foreground))" },
          ].map(x => (
            <div key={x.label} style={{
              padding: "12px 10px", borderRadius: 14, textAlign: "center",
              background: "hsl(var(--muted) / 0.12)",
              border: "1px solid hsl(var(--border))",
            }}>
              <x.Icon size={16} style={{ color: x.color, margin: "0 auto 6px", display: "block" }} />
              <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.15rem", color: x.color }}>{x.val}</div>
              <div style={{ fontFamily: fontApp, fontSize: "0.6rem", color: "hsl(var(--muted-foreground))", textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 2 }}>{x.label}</div>
            </div>
          ))}
        </div>

        <p style={{
          margin: "14px 0 0",
          fontFamily: fontApp, fontSize: "0.82rem",
          lineHeight: 1.6, color: "hsl(var(--muted-foreground))",
        }}>
          {analysis.verdict === "Elite"    && "Clean read — you marked real signals without noise."}
          {analysis.verdict === "Partial"  && "Good instincts — tighten timing and watch for filler taps."}
          {analysis.verdict === "Blindspot"&& "Replay once: separate pain and urgency from politeness."}
        </p>
      </div>

      {/* Timeline — labels only after the run */}
      <div style={{ marginBottom: 16 }}>
        <div style={{
          fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.14em",
          fontWeight: 800, color: "hsl(var(--muted-foreground))",
          textTransform: "uppercase", marginBottom: 10,
        }}>
          Timeline — tap a dot for detail
        </div>
        <div style={{
          position: "relative", height: 48,
          borderRadius: 12, background: "hsl(var(--muted) / 0.15)",
          border: "1px solid hsl(var(--border))",
          marginBottom: 8,
        }}>
          {/* Track line */}
          <div style={{
            position: "absolute", left: 14, right: 14, top: "50%",
            height: 2, transform: "translateY(-50%)",
            borderRadius: 99, background: "hsl(var(--border))",
          }} />
          {analysis.markers.map(m => {
            const left = `${Math.min(92, Math.max(8, (m.t / totalDuration) * 100))}%`;
            const isSel = selMarker === m.id;
            const col =
              m.kind === "hit"     ? "hsl(var(--success))"    :
              m.kind === "miss"    ? "hsl(var(--warning))"    :
              "hsl(var(--muted-foreground))";
            return (
              <motion.button
                key={m.id}
                type="button"
                whileHover={{ scale: 1.2 }}
                onClick={() => setSelMarker(m.id === selMarker ? null : m.id)}
                style={{
                  position: "absolute", left, top: "50%",
                  transform: "translate(-50%, -50%)",
                  width: isSel ? 16 : 11, height: isSel ? 16 : 11,
                  borderRadius: m.kind === "phantom" ? 3 : "50%",
                  background: col,
                  border: "2px solid hsl(var(--card))",
                  cursor: "pointer", padding: 0,
                  boxShadow: isSel ? `0 0 0 4px ${col}33` : "none",
                  zIndex: isSel ? 2 : 1,
                  transition: "width 0.15s, height 0.15s",
                }}
              />
            );
          })}
        </div>

        {/* Legend */}
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {(["hit", "miss", "phantom"] as const).map(k => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <div style={{
                width: 8, height: 8,
                borderRadius: k === "phantom" ? 2 : "50%",
                background: k === "hit" ? "hsl(var(--success))" : k === "miss" ? "hsl(var(--warning))" : "hsl(var(--muted-foreground))",
              }} />
              <span style={{ fontFamily: fontApp, fontSize: "0.68rem", color: "hsl(var(--muted-foreground))", textTransform: "capitalize" }}>{k}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Selected marker detail */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: "hidden", marginBottom: 14 }}
          >
            <div style={{
              padding: "14px 16px", borderRadius: 14,
              background: "hsl(var(--card))",
              border: "1px solid hsl(var(--border))",
            }}>
              <div style={{
                fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.1em",
                fontWeight: 800, textTransform: "uppercase",
                color: selected.kind === "hit" ? "hsl(var(--success))" : selected.kind === "miss" ? "hsl(var(--warning))" : "hsl(var(--muted-foreground))",
                marginBottom: 6,
              }}>
                {selected.kind} · {selected.t.toFixed(1)}s
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "0.86rem", lineHeight: 1.5, color: "hsl(var(--foreground) / 0.92)" }}>
                {selected.label}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        whileHover={{ y: -1 }}
        onClick={onComplete}
        style={{
          width: "100%", padding: "15px", borderRadius: 14, border: "none",
          cursor: "pointer", fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem",
          background: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))",
        }}
      >
        Continue
      </motion.button>
    </motion.div>
  );
}