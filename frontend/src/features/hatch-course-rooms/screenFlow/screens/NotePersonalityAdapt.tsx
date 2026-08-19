"use client";

import { useMemo, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, Check, HeartHandshake, Microscope, Sparkles, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotePersonalityAdaptScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockNotePersonalityAdaptPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const DEFAULT_ORDER: WardrobePersonality[] = ["driver", "expressive", "analytical", "amiable"];

const PERSONALITY_META: Record<
  WardrobePersonality,
  {
    tagline: string;
    reminder: string;
    Icon: typeof Zap;
  }
> = {
  driver: {
    tagline: "Results-focused. No fluff.",
    reminder: "Outcomes first, respect their time, clear next step.",
    Icon: Zap,
  },
  expressive: {
    tagline: "Energetic. Needs the big picture.",
    reminder: "Energy and story before dense detail; paint the picture.",
    Icon: Sparkles,
  },
  analytical: {
    tagline: "Data-driven. Process first.",
    reminder: "Proof, patience, no hype — let them verify.",
    Icon: Microscope,
  },
  amiable: {
    tagline: "Relationship-led. Consensus needed.",
    reminder: "Warmth and safety; no pressure, include their people.",
    Icon: HeartHandshake,
  },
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
  const [completionNotified, setCompletionNotified] = useState(false);

  const rows = labels.map((label, i) => {
    const key = inferKey(label, i);
    const meta = PERSONALITY_META[key];
    return { label, key, ...meta };
  });

  const selectedRow = selected !== null ? rows[selected] : null;

  useEffect(() => {
    if (selected !== null && !completionNotified) {
      onComplete();
      setCompletionNotified(true);
    }
  }, [selected, completionNotified, onComplete]);

  return (
    <div
      className="flex w-full flex-1 flex-col items-center px-6 pb-28 pt-16 sm:px-10 sm:pt-20 lg:px-12 lg:pt-24"
      style={{ fontFamily: fontApp }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-[var(--lesson-content-max,640px)]"
      >
        <div className="mb-5 flex items-start gap-3.5 sm:gap-4">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]"
            aria-hidden
          >
            <Brain size={22} strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[0.55rem] font-extrabold uppercase tracking-[0.2em] text-[color:var(--blue)]">
              Mindset pause
            </p>
            <p className="mt-2 text-[0.94rem] font-semibold leading-snug text-[color:var(--t1)]">
              {promptText}
            </p>
            <p className="mt-2 text-[0.72rem] leading-relaxed text-[color:var(--t2)]">
              Not scored — pick who this prospect feels like so the next blocks match your read.
            </p>
          </div>
        </div>

        <div className="mb-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rows.map((row, i) => {
            const isSel = selected === i;
            const Icon = row.Icon;

            return (
              <motion.button
                key={`${row.label}-${i}`}
                type="button"
                onClick={() => setSelected(i)}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                className={cn(
                  "relative overflow-hidden rounded-2xl border p-4 text-left transition-shadow duration-200",
                  isSel
                    ? "border-[color:var(--bb)] bg-[color:var(--bt)] shadow-[0_10px_28px_-8px_rgba(79,140,255,0.18)]"
                    : "border-[color:var(--line2)] bg-[color:var(--s2)] hover:shadow-sm",
                )}
              >
                <div
                  className={cn(
                    "absolute inset-x-0 top-0 h-[3px]",
                    isSel ? "bg-[color:var(--blue)]" : "bg-[color:var(--bt)]",
                  )}
                />

                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                      isSel
                        ? "border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]"
                        : "border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)]",
                    )}
                  >
                    <Icon size={18} strokeWidth={2} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[0.88rem] font-black tracking-tight text-[color:var(--t1)]">
                        {row.label}
                      </span>
                      {isSel ? (
                        <motion.span
                          initial={{ scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--blue)] text-white"
                        >
                          <Check size={12} strokeWidth={3} />
                        </motion.span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
                      {row.tagline}
                    </p>
                    <p className="mt-2 text-[0.72rem] leading-relaxed text-[color:var(--t2)]">
                      {row.reminder}
                    </p>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {selectedRow ? (
            <motion.div
              key={selectedRow.key}
              initial={{ opacity: 0, y: 8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, y: -4, height: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="mt-4 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3.5">
                <p className="text-[0.58rem] font-extrabold uppercase tracking-[0.14em] text-[color:var(--blue)]">
                  Locked in · adapt like this
                </p>
                <p className="mt-2 text-[0.82rem] font-medium leading-relaxed text-[color:var(--t1)]">
                  For a <strong>{selectedRow.label}</strong> buyer: {selectedRow.reminder}
                </p>
                <p className="mt-2 text-[0.68rem] text-[color:var(--t2)]">
                  Use <strong className="text-[color:var(--t1)]">Continue</strong> when you&apos;re
                  ready for the next block.
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-4 text-center text-[0.68rem] text-[color:var(--t2)]"
            >
              Tap one type above to continue.
            </motion.p>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
