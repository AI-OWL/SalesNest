"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { NotePersonalityAdaptScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockNotePersonalityAdaptPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const ACCENT: Record<WardrobePersonality, { accentVar: string; accentTextVar: string }> = {
  driver: { accentVar: "--sf-pers-driver-accent", accentTextVar: "--sf-pers-driver-accent-text" },
  expressive: {
    accentVar: "--sf-pers-expressive-accent",
    accentTextVar: "--sf-pers-expressive-accent-text",
  },
  analytical: {
    accentVar: "--sf-pers-analytical-accent",
    accentTextVar: "--sf-pers-analytical-accent-text",
  },
  amiable: { accentVar: "--sf-pers-amiable-accent", accentTextVar: "--sf-pers-amiable-accent-text" },
};

const DEFAULT_ORDER: WardrobePersonality[] = ["driver", "expressive", "analytical", "amiable"];

const REMINDER: Record<WardrobePersonality, string> = {
  driver: "Outcomes first, respect their time, clear next step.",
  expressive: "Energy and story before dense detail; paint the picture.",
  analytical: "Proof, patience, no hype — let them verify.",
  amiable: "Warmth and safety; no pressure, include their people.",
};

function inferKey(label: string, index: number): WardrobePersonality {
  const n = label.trim().toLowerCase();
  if (n.includes("driver")) return "driver";
  if (n.includes("expressive")) return "expressive";
  if (n.includes("analytical")) return "analytical";
  if (n.includes("amiable")) return "amiable";
  return DEFAULT_ORDER[index % DEFAULT_ORDER.length]!;
}

export interface NotePersonalityAdaptProps {
  screen: NotePersonalityAdaptScreen;
  onComplete: () => void;
}

export function NotePersonalityAdapt({ screen, onComplete }: NotePersonalityAdaptProps) {
  const labels = useMemo(() => {
    const t = screen.payload?.personalityTypes;
    if (t?.length) return t;
    return mockNotePersonalityAdaptPayload.personalityTypes;
  }, [screen.payload?.personalityTypes]);

  const promptText =
    screen.payload?.promptText?.trim() || mockNotePersonalityAdaptPayload.promptText;

  const [selected, setSelected] = useState<number | null>(null);

  const rows = labels.map((label, i) => {
    const key = inferKey(label, i);
    return { label, key, reminder: REMINDER[key] };
  });

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "20px 16px 100px",
        width: "100%",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ width: "100%", maxWidth: 440 }}
      >
        <div style={{ marginBottom: 14, textAlign: "center" }}>
          <div
            style={{
              fontFamily: fontApp,
              fontSize: "0.55rem",
              letterSpacing: "0.2em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
            }}
          >
            Mindset pause
          </div>
          <p
            style={{
              margin: "10px 0 0",
              fontFamily: fontApp,
              fontSize: "0.92rem",
              lineHeight: 1.45,
              fontWeight: 600,
              color: "hsl(var(--foreground))",
            }}
          >
            {promptText}
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
            marginBottom: 16,
          }}
        >
          {rows.map((row, i) => {
            const ac = ACCENT[row.key];
            const isSel = selected === i;
            return (
              <motion.button
                key={`${row.label}-${i}`}
                type="button"
                onClick={() => setSelected(i)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                style={{
                  textAlign: "left",
                  borderRadius: 14,
                  padding: "14px 12px",
                  border: isSel
                    ? `2px solid hsl(var(${ac.accentVar}))`
                    : "1px solid hsl(var(--border))",
                  background: isSel ? `hsl(var(${ac.accentVar}) / 0.12)` : "hsl(var(--card))",
                  cursor: "pointer",
                  boxShadow: isSel ? `0 0 0 3px hsl(var(${ac.accentVar}) / 0.15)` : undefined,
                }}
              >
                <div
                  style={{
                    fontFamily: fontApp,
                    fontWeight: 900,
                    fontSize: "0.82rem",
                    color: isSel ? `hsl(var(${ac.accentTextVar}))` : "hsl(var(--foreground))",
                    marginBottom: 6,
                  }}
                >
                  {row.label}
                </div>
                <div
                  style={{
                    fontFamily: fontApp,
                    fontSize: "0.68rem",
                    lineHeight: 1.4,
                    color: "hsl(var(--muted-foreground))",
                  }}
                >
                  {row.reminder}
                </div>
              </motion.button>
            );
          })}
        </div>

        <motion.button
          type="button"
          disabled={selected === null}
          whileHover={selected !== null ? { scale: 1.02 } : {}}
          whileTap={selected !== null ? { scale: 0.98 } : {}}
          onClick={() => onComplete()}
          style={{
            width: "100%",
            borderRadius: 14,
            padding: "14px 16px",
            fontFamily: fontApp,
            fontWeight: 800,
            fontSize: "0.88rem",
            letterSpacing: "0.06em",
            border: "none",
            cursor: selected !== null ? "pointer" : "not-allowed",
            opacity: selected !== null ? 1 : 0.45,
            background: selected !== null ? "hsl(var(--hatch-flow-accent))" : "hsl(var(--muted))",
            color:
              selected !== null ? "hsl(var(--hatch-flow-accent-foreground))" : "hsl(var(--muted-foreground))",
          }}
        >
          Continue
        </motion.button>
      </motion.div>
    </div>
  );
}
