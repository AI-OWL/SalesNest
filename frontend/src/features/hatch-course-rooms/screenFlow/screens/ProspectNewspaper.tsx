"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { ProspectNewspaperScreen } from "../screenFlowTypes";

export interface ProspectNewspaperProps {
  screen: ProspectNewspaperScreen;
  onComplete: () => void;
}

// Uses global design tokens — neutral borders, no hex
const fontApp = "var(--font-app)";

// keyframes injected once
const STYLES = `
@keyframes radarSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes radarPing  { 0% { transform: translate(-50%,-50%) scale(1); opacity:.8; } 100% { transform: translate(-50%,-50%) scale(2.4); opacity:0; } }
@keyframes pulse      { 0%,100%{ opacity:1; } 50%{ opacity:.4; } }
`;

export function ProspectNewspaper({ screen, onComplete }: ProspectNewspaperProps) {
  const { headlines, signalIndices, instruction, accountName, accountMeta } =
    screen.payload;

  const total = signalIndices.length;
  const [signals,  setSignals]  = useState<Set<number>>(new Set());
  const [noiseIdx, setNoiseIdx] = useState<number | null>(null);

  const found           = signals.size;
  const allSignalsFound = found >= total;

  useEffect(() => {
    if (allSignalsFound) onComplete();
  }, [allSignalsFound, onComplete]);

  function handleClick(index: number) {
    if (signals.has(index)) return;
    if (signalIndices.includes(index)) {
      setSignals((prev) => new Set(prev).add(index));
    } else {
      setNoiseIdx(index);
      setTimeout(() => setNoiseIdx(null), 900);
    }
  }

  const words     = (accountName ?? "MOMENTUM CORP").split(" ");
  const nameFront = words.slice(0, -1).join(" ");
  const nameLast  = words.slice(-1)[0];

  return (
    <>
      <style>{STYLES}</style>
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 20px 100px",
          width: "100%",
          gap: 16,
        }}
      >
        {/* ── .radar-feed — single card, neutral borders ── */}
        <div
          style={{
            width: "100%",
            maxWidth: 560,
            background: "hsl(var(--card))",
            border: "1px solid hsl(var(--border-strong))",
            borderRadius: 12,
            boxShadow: "var(--sf-card-shadow)",
            overflow: "hidden",
          }}
        >
          {/* ── .rf-header ── */}
          <div
            style={{
              background: "hsl(var(--muted))",
              borderBottom: "1px solid hsl(var(--border))",
              padding: "12px 16px",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <RadarWidget />

            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1rem", letterSpacing: "0.06em", textTransform: "uppercase", color: "hsl(var(--foreground))" }}>
                {nameFront}{nameFront ? " " : ""}<span style={{ color: "hsl(var(--hatch-flow-accent))" }}>{nameLast}</span>
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "0.62rem", color: "hsl(var(--muted-foreground))", marginTop: 2, letterSpacing: "0.08em" }}>
                {accountMeta ?? `// INTEL STREAM · ${headlines.length} ITEMS INCOMING`}
              </div>
            </div>

            {/* .rf-live-badge */}
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.6rem",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                background: "hsl(var(--destructive) / 0.15)",
                border: "1px solid hsl(var(--destructive) / 0.4)",
                color: "hsl(var(--destructive))",
                padding: "3px 8px",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <span style={{
                width: 5, height: 5,
                background: "hsl(var(--destructive))",
                borderRadius: "50%",
                display: "inline-block",
                animation: "pulse 1s ease infinite",
              }} />
              LIVE
            </div>
          </div>

          {/* ── .rf-instr ── */}
          <div
            style={{
              padding: "10px 16px",
              fontFamily: fontApp,
              fontSize: "0.68rem",
              color: "hsl(var(--foreground) / 0.85)",
              letterSpacing: "0.06em",
              borderBottom: "1px solid hsl(var(--border))",
              background: "hsl(var(--muted) / 0.5)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span style={{ color: "hsl(var(--hatch-flow-accent))" }}>&gt;</span>
            {instruction ?? "tap items that signal change, pain, or urgency — ignore the noise"}
          </div>

          {/* ── .rf-items ── */}
          <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 7 }}>
            {headlines.map((item, i) => (
              <FeedItem
                key={i}
                item={item}
                isSignal={signals.has(i)}
                isNoise={noiseIdx === i}
                isLast={i === headlines.length - 1}
                onClick={() => handleClick(i)}
              />
            ))}
          </div>

          {/* ── .rf-tally ── */}
          <div
            style={{
              padding: "10px 16px",
              borderTop: "1px solid hsl(var(--border))",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "hsl(var(--muted))",
            }}
          >
            <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
              {Array.from({ length: total }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    width: 8, height: 8,
                    borderRadius: 1,
                    background: i < found ? "hsl(var(--hatch-flow-accent))" : "hsl(var(--border-strong))",
                    boxShadow: i < found ? "0 0 6px hsl(var(--hatch-flow-accent) / 0.4)" : "none",
                    transition: "background 0.3s, box-shadow 0.3s",
                  }}
                />
              ))}
            </div>
            <span style={{ fontFamily: fontApp, fontSize: "0.65rem", color: "hsl(var(--muted-foreground))", letterSpacing: "0.1em" }}>
              {allSignalsFound ? `ALL ${total} SIGNALS LOCKED ✓` : `${found} / ${total} SIGNALS FOUND`}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

// ── Feed item  ·  .rf-item ───────────────────────────────────────────────────

type HeadlineItem =
  | string
  | { icon?: string; text: string; signalTag?: string; strength?: number };

function FeedItem({
  item,
  isSignal,
  isNoise,
  isLast,
  onClick,
}: {
  item: HeadlineItem;
  isSignal: boolean;
  isNoise: boolean;
  isLast: boolean;
  onClick: () => void;
}) {
  const icon      = typeof item === "string" ? "📰" : (item.icon ?? "📰");
  const text      = typeof item === "string" ? item : item.text;
  const signalTag = typeof item === "string" ? undefined : item.signalTag;
  const strength  = typeof item === "string" ? undefined : item.strength;

  return (
    <motion.div
      onClick={isSignal ? undefined : onClick}
      animate={
        isNoise
          ? { opacity: 0.25, filter: "blur(1px)" }
          : isSignal
          ? { scale: [0.92, 1.03, 1], opacity: 1, filter: "blur(0px)" }
          : { opacity: 1, filter: "blur(0px)" }
      }
      transition={{ duration: isNoise ? 0.4 : 0.3 }}
      style={{
        display: "grid",
        gridTemplateColumns: "36px 1fr auto",
        alignItems: "start",
        gap: 10,
        padding: "11px 13px",
        background: isSignal ? "hsl(var(--hatch-flow-accent) / 0.06)" : "hsl(var(--muted))",
        border: `1px solid ${isSignal ? "hsl(var(--border-strong))" : "hsl(var(--border))"}`,
        borderRadius: 8,
        cursor: isSignal ? "default" : "pointer",
        position: "relative",
        overflow: "hidden",
        transition: "border-color 0.18s, background 0.18s",
      }}
      onMouseEnter={(e) => {
        if (!isSignal && !isNoise)
          (e.currentTarget as HTMLDivElement).style.borderColor = "hsl(var(--border-strong))";
      }}
      onMouseLeave={(e) => {
        if (!isSignal)
          (e.currentTarget as HTMLDivElement).style.borderColor = isSignal ? "hsl(var(--border-strong))" : "hsl(var(--border))";
      }}
    >
      {/* icon col */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, paddingTop: 2 }}>
        <div
          style={{
            width: 28, height: 28,
            borderRadius: 6,
            background: isSignal ? "hsl(var(--hatch-flow-accent) / 0.12)" : "hsl(var(--card))",
            border: `1px solid ${isSignal ? "hsl(var(--border-strong))" : "hsl(var(--border))"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "0.85rem",
            transition: "background 0.18s, border-color 0.18s",
          }}
        >
          {icon}
        </div>
        {!isLast && (
          <div style={{ width: 1, flex: 1, background: "hsl(var(--border))", minHeight: 10 }} />
        )}
      </div>

      {/* text col */}
      <div>
        <div style={{
          fontSize: "0.84rem",
          lineHeight: 1.5,
          color: isSignal ? "hsl(var(--foreground))" : "hsl(var(--muted-foreground))",
          fontWeight: 500,
          transition: "color 0.18s",
        }}>
          {text}
        </div>
        <AnimatePresence>
          {isSignal && signalTag && (
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25 }}
              style={{
                marginTop: 6,
                fontFamily: fontApp,
                fontSize: "0.58rem",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "hsl(var(--hatch-flow-accent))",
                background: "hsl(var(--hatch-flow-accent) / 0.1)",
                border: "1px solid hsl(var(--border-strong))",
                padding: "2px 7px",
                width: "fit-content",
              }}
            >
              ✓ {signalTag}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* strength bars — right col */}
      {strength !== undefined && (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 3,
          paddingTop: 4,
          opacity: isSignal ? 1 : 0,
          transition: "opacity 0.3s",
        }}>
          <span style={{ fontFamily: fontApp, fontSize: "0.52rem", color: "hsl(var(--muted-foreground))", letterSpacing: "0.1em", whiteSpace: "nowrap" }}>
            SIGNAL
          </span>
          <div style={{ display: "flex", gap: 2, alignItems: "flex-end" }}>
            {[6, 9, 12].map((h, bi) => (
              <div
                key={bi}
                style={{
                  width: 4,
                  height: h,
                  background: bi < (strength ?? 0) ? "hsl(var(--hatch-flow-accent))" : "hsl(var(--border))",
                  boxShadow: bi < (strength ?? 0) ? "0 0 4px hsl(var(--hatch-flow-accent) / 0.4)" : "none",
                }}
              />
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ── Radar widget ─────────────────────────────────────────────────────────────

function RadarWidget() {
  return (
    <div style={{ width: 34, height: 34, flexShrink: 0, position: "relative" }}>
      <div style={{
        position: "absolute", inset: 0,
        borderRadius: "50%",
        border: "1px solid hsl(var(--border-strong))",
      }} />
      <div style={{
        position: "absolute",
        top: "50%", left: "50%",
        width: 17, height: 17,
        transformOrigin: "0 0",
        animation: "radarSpin 2s linear infinite",
        background: "conic-gradient(from 0deg, hsl(var(--hatch-flow-accent) / 0.4) 0deg, transparent 60deg)",
        filter: "drop-shadow(0 0 3px hsl(var(--hatch-flow-accent) / 0.3))",
      }} />
      <div style={{
        position: "absolute",
        top: "50%", left: "50%",
        transform: "translate(-50%, -50%)",
        width: 6, height: 6,
        background: "hsl(var(--hatch-flow-accent))",
        borderRadius: "50%",
        boxShadow: "0 0 8px hsl(var(--hatch-flow-accent) / 0.4)",
        zIndex: 2,
      }}>
        <div style={{
          position: "absolute",
          top: "50%", left: "50%",
          width: 14, height: 14,
          marginTop: -7, marginLeft: -7,
          border: "1px solid hsl(var(--border-strong))",
          borderRadius: "50%",
          animation: "radarPing 2s ease-out infinite",
        }} />
      </div>
    </div>
  );
}