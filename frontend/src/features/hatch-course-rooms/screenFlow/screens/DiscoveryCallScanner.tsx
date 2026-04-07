"use client";

import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import { Mic } from "lucide-react";
import type { DiscoveryCallScannerScreen } from "../screenFlowTypes";

export interface DiscoveryCallScannerProps {
  screen: DiscoveryCallScannerScreen;
  onComplete: () => void;
}

const fontApp = "var(--font-app)";

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const blockCardStyle: React.CSSProperties = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: 16,
  overflow: "hidden",
  boxShadow: "0 -2px 24px hsl(var(--hatch-flow-highlight) / 0.08), 6px 0 28px hsl(var(--hatch-flow-highlight) / 0.1), 0 4px 20px hsl(var(--foreground) / 0.06)",
};

export function DiscoveryCallScanner({ screen, onComplete }: DiscoveryCallScannerProps) {
  const { transcript, signalSentenceIndices, instruction, callTitle } = screen.payload;

  const signalSet = useMemo(() => new Set(signalSentenceIndices), [signalSentenceIndices]);
  const totalSignals = signalSentenceIndices.length;

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);

  const allSignalsFound =
    totalSignals > 0 &&
    selected.size === totalSignals &&
    [...selected].every((i) => signalSet.has(i));

  useEffect(() => {
    if (allSignalsFound) onComplete();
  }, [allSignalsFound, onComplete]);

  function handleClick(index: number) {
    if (selected.has(index)) return;
    if (signalSet.has(index)) {
      setSelected((prev) => new Set(prev).add(index));
    } else {
      setWrongIndex(index);
      setTimeout(() => setWrongIndex(null), 600);
    }
  }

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
        padding: "32px 20px 100px",
        width: "100%",
      }}
    >
      <div style={{ width: "100%", maxWidth: 600 }}>
        <div style={blockCardStyle}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "16px 20px",
              borderBottom: "1px solid hsl(var(--border))",
              background: "hsl(var(--muted) / 0.3)",
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "hsl(var(--muted))",
                border: "1px solid hsl(var(--border))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "hsl(var(--muted-foreground))",
              }}
            >
              <Mic size={18} />
            </div>
            <div>
              <span
                style={{
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1.05rem",
                  color: "hsl(var(--hatch-flow-highlight))",
                  letterSpacing: "0.04em",
                }}
              >
                Signal Scanner: Live Transcript
              </span>
              {callTitle && (
                <div style={{ fontFamily: fontApp, fontSize: "0.7rem", color: "hsl(var(--muted-foreground))", marginTop: 4 }}>
                  {callTitle}
                </div>
              )}
            </div>
          </div>

          <div style={{ padding: "20px 22px" }}>
            {instruction && (
              <p style={{ fontSize: "0.82rem", color: "hsl(var(--muted-foreground))", marginBottom: 16, lineHeight: 1.5 }}>
                {instruction}
              </p>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {transcript.map((sentence, index) => {
                const isSelected = selected.has(index);
                const isWrong = wrongIndex === index;
                const time = formatTime(4 * 60 + index * 18);
                const speaker = index % 2 === 0 ? "Buyer" : "Rep";
                return (
                  <motion.button
                    key={index}
                    type="button"
                    onClick={() => handleClick(index)}
                    whileHover={{ scale: 1.005 }}
                    whileTap={{ scale: 0.995 }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "12px 14px",
                      borderRadius: 10,
                      border: isWrong
                        ? "2px solid hsl(var(--destructive))"
                        : isSelected
                          ? "2px solid hsl(var(--hatch-flow-highlight))"
                          : "1px solid transparent",
                      background: isWrong
                        ? "hsl(var(--destructive) / 0.08)"
                        : isSelected
                          ? "hsl(var(--hatch-flow-highlight) / 0.1)"
                          : "transparent",
                      cursor: "pointer",
                      outline: "none",
                      fontSize: "0.88rem",
                      lineHeight: 1.6,
                      color: "hsl(var(--foreground))",
                    }}
                  >
                    <span style={{ marginRight: 8, opacity: isSelected ? 1 : 0.4 }}>
                      {isSelected ? "✓" : "○"}
                    </span>
                    <span style={{ fontFamily: fontApp, fontSize: "0.7rem", color: "hsl(var(--muted-foreground))", marginRight: 8 }}>
                      [{time}]
                    </span>
                    <span style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--hatch-flow-highlight))", marginRight: 6 }}>
                      {speaker}:
                    </span>
                    {sentence}
                  </motion.button>
                );
              })}
            </div>
            <div style={{ marginTop: 14, fontFamily: fontApp, fontSize: "0.7rem", color: "hsl(var(--muted-foreground))" }}>
              Highlighted {selected.size} of {totalSignals} ICP signal sentences
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
