"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, DoorOpen, DoorClosed, Shirt, Check, X, Minus } from "lucide-react";
import type { DressingRoomScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockDressingRoomPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const WARDROBE: {
  id: string;
  label: string;
  cat: "content" | "pace" | "relationship" | "structure";
}[] = [
  { id: "lead_data",    label: "Lead with data",         cat: "content"      },
  { id: "open_story",   label: "Open with a story",       cat: "content"      },
  { id: "ask_pitch",    label: "Ask before you pitch",    cat: "structure"    },
  { id: "match_pace",   label: "Match their pace",        cat: "pace"         },
  { id: "give_control", label: "Give them control",       cat: "pace"         },
  { id: "rapport",      label: "Build rapport first",     cat: "relationship" },
  { id: "vision",       label: "Paint the vision",        cat: "content"      },
  { id: "challenge",    label: "Challenge them gently",   cat: "structure"    },
  { id: "validate",     label: "Validate their feelings", cat: "relationship" },
  { id: "team",         label: "Include their team",      cat: "relationship" },
  { id: "proof",        label: "Bring social proof",      cat: "content"      },
  { id: "time",         label: "Give them time",          cat: "pace"         },
];

const CAT_COLORS: Record<string, { pill: string; dot: string }> = {
  content:      { pill: "hsl(var(--primary) / 0.12)",    dot: "hsl(var(--primary))" },
  pace:         { pill: "hsl(200 72% 55% / 0.12)",       dot: "hsl(200 72% 55%)" },
  relationship: { pill: "hsl(158 55% 46% / 0.12)",       dot: "hsl(158 55% 46%)" },
  structure:    { pill: "hsl(280 55% 62% / 0.12)",       dot: "hsl(280 55% 62%)" },
};

const FILTER_LABEL: Record<"all" | "content" | "pace" | "relationship" | "structure", string> = {
  all: "All",
  content: "Content",
  pace: "Pace",
  relationship: "Trust",
  structure: "Structure",
};

const P_STYLES: Record<WardrobePersonality, {
  label: string;
  accent: string;
  accentMid: string;
  accentDim: string;
  accentText: string;
  headerBg: string;
}> = {
  driver:     { label: "Driver",     accent: "hsl(14 85% 55%)",    accentMid: "hsl(14 85% 55% / 0.25)",  accentDim: "hsl(14 85% 55% / 0.08)",  accentText: "hsl(14 80% 62%)",  headerBg: "hsl(14 80% 14%)"  },
  expressive: { label: "Expressive", accent: "hsl(270 65% 62%)",   accentMid: "hsl(270 65% 62% / 0.25)", accentDim: "hsl(270 65% 62% / 0.08)", accentText: "hsl(270 65% 72%)", headerBg: "hsl(270 60% 14%)" },
  analytical: { label: "Analytical", accent: "hsl(205 75% 55%)",   accentMid: "hsl(205 75% 55% / 0.25)", accentDim: "hsl(205 75% 55% / 0.08)", accentText: "hsl(205 75% 68%)", headerBg: "hsl(205 70% 12%)" },
  amiable:    { label: "Amiable",    accent: "hsl(155 55% 45%)",   accentMid: "hsl(155 55% 45% / 0.25)", accentDim: "hsl(155 55% 45% / 0.08)", accentText: "hsl(155 55% 60%)", headerBg: "hsl(155 50% 10%)" },
};

function wLabel(id: string) { return WARDROBE.find(w => w.id === id)?.label ?? id; }
function wCat(id: string)   { return WARDROBE.find(w => w.id === id)?.cat ?? "content"; }

function scoreOutfit(picked: string[], correct: [string, string, string]) {
  const s = new Set(correct);
  const m = picked.filter(p => s.has(p)).length;
  return m === 3 ? "open" : m === 2 ? "ajar" : "slam";
}

function reactionCopy(p: WardrobePersonality, door: "open" | "ajar" | "slam") {
  const M: Record<WardrobePersonality, Record<"open" | "ajar" | "slam", { quote: string; why: string }>> = {
    driver:     { open: { quote: "\u201cOkay \u2014 you\u2019re speaking my language. Let\u2019s go.\u201d", why: "All three moves signalled speed, outcomes, and respect for their time. Drivers open up when they feel like you\u2019re on their level from the first word." }, ajar: { quote: "\u201cI\u2019ll hear you out. But get to the point fast.\u201d", why: "Two right moves bought patience, but the miss softened an approach that should have stayed sharp." }, slam: { quote: "\u201cThis isn\u2019t the right energy. We\u2019re done.\u201d", why: "Rapport-building and vision read as delays to a Driver. Every touch needs to signal direct value." } },
    expressive: { open: { quote: "\u201cYES. This is exactly the energy I needed.\u201d", why: "Vision, story, and validation hit every part of how Expressives process trust. They felt understood and inspired at the same moment." }, ajar: { quote: "\u201cI love this direction \u2014 but what\u2019s the bigger story?\u201d", why: "Close \u2014 but Expressives need the full emotional arc before they fully commit." }, slam: { quote: "\u201cWhoa \u2014 I\u2019m still getting excited and you went cold.\u201d", why: "Data and process before vision kills an Expressive\u2019s momentum immediately." } },
    analytical: { open: { quote: "\u201cGood. I appreciate you\u2019re not rushing me.\u201d", why: "Data, time, and ask-first sent one message: you\u2019re here on their terms. That\u2019s the only way an Analytical opens." }, ajar: { quote: "\u201cAlright. But I\u2019ll need everything documented.\u201d", why: "Two right moves, but the miss introduced friction in their verification process." }, slam: { quote: "\u201cI still have twelve questions.\u201d", why: "Story and rapport without data feel like deflection to an Analytical." } },
    amiable:    { open: { quote: "\u201cThat\u2019s so refreshing. Most people just push me.\u201d", why: "Rapport, validation, and team inclusion told this Amiable: you\u2019re safe and no one will be steamrolled." }, ajar: { quote: "\u201cThat\u2019s nice \u2014 can we loop in my colleague?\u201d", why: "Warm but didn\u2019t go deep enough on team inclusion and validation." }, slam: { quote: "\u201cI\u2019m not sure I\u2019m ready for this yet.\u201d", why: "Speed without warmth reads as pressure. Amiables close quietly \u2014 which is the worst outcome." } },
  };
  return M[p][door];
}

export interface ActivityDressingRoomProps {
  screen: DressingRoomScreen;
  onComplete: () => void;
}

export function ActivityDressingRoom({ screen, onComplete }: ActivityDressingRoomProps) {
  const rounds = useMemo(
    () => screen.payload?.rounds?.length ? screen.payload.rounds! : mockDressingRoomPayload.rounds!,
    [screen.payload?.rounds],
  );

  const [rIdx,    setRIdx]    = useState(0);
  const [slots,   setSlots]   = useState<(string | null)[]>([null, null, null]);
  const [phase,   setPhase]   = useState<"pick" | "reveal">("pick");
  const [result,  setResult]  = useState<{
    door: "open" | "ajar" | "slam";
    breakdown: { id: string; status: "right" | "wrong" | "missed" }[];
    quote: string;
    why: string;
  } | null>(null);
  const [scores,  setScores]  = useState<number[]>([]);
  const [showEnd, setShowEnd] = useState(false);
  const [catFilter, setCatFilter] = useState<"all" | "content" | "pace" | "relationship" | "structure">("all");

  const round  = rounds[rIdx];
  const ps     = P_STYLES[round?.personality ?? "driver"];
  const filled = slots.every(Boolean);

  const wardrobeFiltered = useMemo(
    () => catFilter === "all" ? WARDROBE : WARDROBE.filter(w => w.cat === catFilter),
    [catFilter],
  );

  function addItem(id: string) {
    if (phase !== "pick" || slots.includes(id)) return;
    const e = slots.findIndex(s => s === null);
    if (e < 0) return;
    setSlots(p => { const n = [...p]; n[e] = id; return n; });
  }
  function removeSlot(i: number) {
    if (phase !== "pick") return;
    setSlots(p => { const n = [...p]; n[i] = null; return n; });
  }
  function submit() {
    if (!filled || !round) return;
    const picked = slots.filter(Boolean) as string[];
    const door   = scoreOutfit(picked, round.correctItemIds);
    const cs     = new Set(round.correctItemIds);
    const ps2    = new Set(picked);
    const breakdown: { id: string; status: "right" | "wrong" | "missed" }[] = [
      ...picked.map(id => ({ id, status: cs.has(id) ? "right" as const : "wrong" as const })),
      ...round.correctItemIds.filter(id => !ps2.has(id)).map(id => ({ id, status: "missed" as const })),
    ];
    const { quote, why } = reactionCopy(round.personality, door);
    setResult({ door, breakdown, quote, why });
    setScores(s => [...s, door === "open" ? 3 : door === "ajar" ? 2 : 0]);
    setPhase("reveal");
  }
  function nextRound() {
    if (rIdx >= rounds.length - 1) { setShowEnd(true); return; }
    setRIdx(i => i + 1);
    setSlots([null, null, null]);
    setPhase("pick");
    setResult(null);
    setCatFilter("all");
  }

  // ── END SCREEN ──
  if (showEnd) {
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    const pct   = Math.round((total / max) * 100);
    const ringColor = pct >= 75 ? "hsl(var(--success))" : pct >= 50 ? "hsl(var(--warning))" : "hsl(var(--destructive))";
    const verdict   = pct === 100 ? "Perfect read" : pct >= 75 ? "Sharp instincts" : pct >= 50 ? "Solid — keep refining" : "Replay and retry";
    return (
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ flex: 1, padding: "28px 20px 100px", maxWidth: 480, margin: "0 auto", width: "100%" }}
      >
        {/* Score ring */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ position: "relative", width: 120, height: 120, margin: "0 auto 16px" }}>
            <svg width="120" height="120" viewBox="0 0 120 120" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="60" cy="60" r="52" fill="none" stroke="hsl(var(--muted) / 0.3)" strokeWidth="6" />
              <motion.circle
                cx="60" cy="60" r="52"
                fill="none"
                stroke={ringColor}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 52 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 52 * (1 - pct / 100) }}
                transition={{ duration: 1.2, ease: "easeOut", delay: 0.2 }}
              />
            </svg>
            <div style={{
              position: "absolute", inset: 0,
              display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center",
            }}>
              <span style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.6rem", color: "hsl(var(--foreground))", lineHeight: 1 }}>{pct}%</span>
              <span style={{ fontFamily: fontApp, fontSize: "0.6rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>accuracy</span>
            </div>
          </div>
          <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.25rem", color: "hsl(var(--foreground))", marginBottom: 6 }}>{verdict}</div>
          <div style={{ fontFamily: fontApp, fontSize: "0.82rem", color: "hsl(var(--muted-foreground))" }}>{total} / {max} style points</div>
        </div>

        {/* Round recap rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
          {rounds.map((rr, i) => {
            const rps  = P_STYLES[rr.personality];
            const pts  = scores[i] ?? 0;
            const door = pts === 3 ? "open" : pts === 2 ? "ajar" : "slam";
            const doorColor = door === "open" ? "hsl(var(--success))" : door === "ajar" ? "hsl(var(--warning))" : "hsl(var(--destructive))";
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.06 }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "14px 18px",
                  borderRadius: 16,
                  border: "1px solid hsl(var(--border))",
                  background: "hsl(var(--card))",
                }}
              >
                <div style={{
                  width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                  background: rps.accentDim,
                  border: `1px solid ${rps.accent}33`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: fontApp, fontWeight: 800, fontSize: "1rem", color: rps.accentText,
                }}>
                  {rr.prospectName.charAt(0)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem", color: "hsl(var(--foreground))" }}>{rr.prospectName}</div>
                  <div style={{ fontFamily: fontApp, fontSize: "0.7rem", color: rps.accentText, marginTop: 2 }}>{rps.label}</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                  <span style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.88rem", color: doorColor }}>{pts}/3</span>
                  <span style={{ fontFamily: fontApp, fontSize: "0.6rem", color: doorColor, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    {door === "open" ? "In" : door === "ajar" ? "Partial" : "Closed"}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>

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

  if (!round) return null;

  return (
    <motion.div
      key={rIdx}
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.28 }}
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 480,
        margin: "0 auto",
        padding: "12px 16px 100px",
        overflowY: "auto",
        background: "radial-gradient(ellipse 120% 80% at 50% -20%, hsl(var(--primary) / 0.06), transparent 55%)",
      }}
    >
      <div style={{ marginBottom: 18, textAlign: "center" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Sparkles size={16} style={{ color: ps.accent }} />
          <span
            style={{
              fontFamily: fontApp,
              fontSize: "0.5rem",
              letterSpacing: "0.18em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
            }}
          >
            Dressing room
          </span>
        </div>
        <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.2rem", color: "hsl(var(--foreground))", letterSpacing: "-0.02em" }}>
          Dress for the door
        </div>
        <div style={{ fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--muted-foreground))", marginTop: 4, lineHeight: 1.45 }}>
          Read the cues. Pick three moves. See if they let you in.
        </div>
      </div>

      {/* Step chips */}
      <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {rounds.map((_, i) => (
          <motion.div
            key={i}
            animate={{ scale: i === rIdx ? 1.06 : 1 }}
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              fontFamily: fontApp,
              fontSize: "0.68rem",
              fontWeight: 700,
              border:
                i < rIdx
                  ? "1px solid hsl(var(--success) / 0.45)"
                  : i === rIdx
                    ? `1px solid ${ps.accent}`
                    : "1px solid hsl(var(--border))",
              background: i < rIdx ? "hsl(var(--success) / 0.1)" : i === rIdx ? ps.accentDim : "hsl(var(--card))",
              color: i < rIdx ? "hsl(var(--success))" : i === rIdx ? ps.accentText : "hsl(var(--muted-foreground))",
            }}
          >
            Buyer {i + 1}
          </motion.div>
        ))}
      </div>

      {/* ── BUYER CARD ── */}
      <div style={{
        borderRadius: 22,
        overflow: "hidden",
        border: "1px solid hsl(var(--border))",
        marginBottom: 18,
        boxShadow: `0 16px 48px ${ps.accent}22`,
      }}>
        {/* Colored header strip */}
        <div style={{
          background: ps.headerBg,
          padding: "20px 20px 18px",
          position: "relative",
          overflow: "hidden",
        }}>
          {/* Decorative circle */}
          <div style={{
            position: "absolute", right: -30, top: -30,
            width: 140, height: 140, borderRadius: "50%",
            background: `${ps.accent}18`,
            pointerEvents: "none",
          }} />
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, position: "relative" }}>
            {/* Avatar */}
            <div style={{
              width: 54, height: 54, borderRadius: 16, flexShrink: 0,
              background: ps.accentMid,
              border: `1.5px solid ${ps.accent}55`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: fontApp, fontWeight: 900, fontSize: "1.4rem", color: ps.accentText,
            }}>
              {round.prospectName.charAt(0)}
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
              {/* Type badge */}
              <div style={{
                display: "inline-block", marginBottom: 6,
                padding: "3px 10px", borderRadius: 999,
                background: ps.accentMid, border: `1px solid ${ps.accent}55`,
                fontFamily: fontApp, fontSize: "0.6rem", fontWeight: 800,
                letterSpacing: "0.1em", color: ps.accentText, textTransform: "uppercase",
              }}>
                {ps.label}
              </div>
              <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.1rem", color: "hsl(0 0% 97%)", lineHeight: 1.2 }}>
                {round.prospectName}
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "0.75rem", color: `${ps.accentText}bb`, marginTop: 3 }}>
                {round.role}
              </div>
            </div>
            {/* Round indicator */}
            <div style={{
              fontFamily: fontApp, fontWeight: 700, fontSize: "0.68rem",
              color: `${ps.accentText}88`, flexShrink: 0,
            }}>
              {rIdx + 1} / {rounds.length}
            </div>
          </div>
        </div>

        {/* Cues */}
        <div style={{ background: "hsl(var(--card))", padding: "16px 18px 18px" }}>
          <div
            style={{
              fontFamily: fontApp,
              fontSize: "0.55rem",
              letterSpacing: "0.14em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
              marginBottom: 10,
            }}
          >
            Clues from their world
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {round.cues.map((c, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.06 }}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                  padding: "12px 14px",
                  borderRadius: 14,
                  background: `linear-gradient(135deg, hsl(var(--muted) / 0.14) 0%, ${ps.accentDim} 100%)`,
                  border: `1px solid hsl(var(--border))`,
                  boxShadow: "0 2px 12px hsl(var(--foreground) / 0.03)",
                }}
              >
                <div
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 8,
                    flexShrink: 0,
                    background: ps.accentMid,
                    border: `1px solid ${ps.accent}44`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: fontApp,
                    fontWeight: 800,
                    fontSize: "0.65rem",
                    color: ps.accentText,
                  }}
                >
                  {i + 1}
                </div>
                <span style={{ fontFamily: fontApp, fontSize: "0.84rem", lineHeight: 1.55, color: "hsl(var(--foreground) / 0.92)" }}>{c}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* ── HANGER RAIL ── three slots */}
      <div style={{ marginBottom: 20 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 12,
          }}
        >
          <Shirt size={14} style={{ color: ps.accent }} />
          <span
            style={{
              fontFamily: fontApp,
              fontSize: "0.55rem",
              letterSpacing: "0.14em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
            }}
          >
            Your outfit — tap a hook to clear
          </span>
        </div>
        <div
          style={{
            position: "relative",
            padding: "20px 12px 16px",
            borderRadius: 20,
            border: `1px solid ${ps.accent}33`,
            background: `linear-gradient(180deg, ${ps.accentDim} 0%, hsl(var(--card)) 45%)`,
            boxShadow: `0 12px 36px ${ps.accent}15`,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "12%",
              right: "12%",
              top: 28,
              height: 2,
              borderRadius: 99,
              background: `linear-gradient(90deg, transparent, ${ps.accent}55, transparent)`,
              opacity: 0.6,
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, position: "relative" }}>
            {slots.map((s, i) => {
              const bd = phase === "reveal" && result ? result.breakdown.find((b) => b.id === s) : null;
              const isEmpty = !s;
              const ring =
                bd?.status === "right"
                  ? "hsl(var(--success))"
                  : bd?.status === "wrong"
                    ? "hsl(var(--destructive))"
                    : bd?.status === "missed"
                      ? "hsl(var(--warning))"
                      : s
                        ? ps.accent
                        : "hsl(var(--border))";
              return (
                <motion.div
                  key={i}
                  layout
                  style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, minWidth: 0 }}
                >
                  <div style={{ height: 10, width: 2, background: `${ps.accent}66`, borderRadius: 99 }} />
                  <motion.button
                    type="button"
                    disabled={!s || phase !== "pick"}
                    onClick={() => s && removeSlot(i)}
                    whileHover={s && phase === "pick" ? { scale: 1.05 } : {}}
                    whileTap={s && phase === "pick" ? { scale: 0.95 } : {}}
                    style={{
                      width: "100%",
                      maxWidth: 104,
                      minHeight: 92,
                      borderRadius: 16,
                      border: `2px solid ${ring}`,
                      background: isEmpty ? "hsl(var(--muted) / 0.12)" : bd ? "hsl(var(--card))" : ps.accentDim,
                      cursor: s && phase === "pick" ? "pointer" : "default",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "8px 6px",
                      gap: 6,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: fontApp,
                        fontSize: "0.55rem",
                        fontWeight: 800,
                        letterSpacing: "0.08em",
                        color: "hsl(var(--muted-foreground))",
                        textTransform: "uppercase",
                      }}
                    >
                      {i + 1}
                    </span>
                    {s ? (
                      <>
                        <div
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            background:
                              bd?.status === "right"
                                ? "hsl(var(--success))"
                                : bd?.status === "wrong"
                                  ? "hsl(var(--destructive))"
                                  : bd?.status === "missed"
                                    ? "hsl(var(--warning))"
                                    : CAT_COLORS[wCat(s)].dot,
                          }}
                        />
                        <span
                          style={{
                            fontFamily: fontApp,
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            textAlign: "center",
                            lineHeight: 1.3,
                            color: "hsl(var(--foreground))",
                            display: "-webkit-box",
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {wLabel(s)}
                        </span>
                        {bd?.status === "right" && <Check size={14} style={{ color: "hsl(var(--success))" }} />}
                        {bd?.status === "wrong" && <X size={14} style={{ color: "hsl(var(--destructive))" }} />}
                      </>
                    ) : (
                      <span style={{ fontFamily: fontApp, fontSize: "0.68rem", color: "hsl(var(--muted-foreground) / 0.55)", fontStyle: "italic" }}>
                        Empty
                      </span>
                    )}
                  </motion.button>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── WARDROBE ── category filter + grid */}
      {phase === "pick" && (
        <div style={{ marginBottom: 20 }}>
          <div
            style={{
              fontFamily: fontApp,
              fontSize: "0.55rem",
              letterSpacing: "0.14em",
              fontWeight: 800,
              color: "hsl(var(--muted-foreground))",
              textTransform: "uppercase",
              marginBottom: 10,
            }}
          >
            Wardrobe — swipe, then tap
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            {(["all", "content", "pace", "relationship", "structure"] as const).map((f) => {
              const active = catFilter === f;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setCatFilter(f)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    border: active ? `1.5px solid ${ps.accent}` : "1px solid hsl(var(--border))",
                    background: active ? ps.accentDim : "hsl(var(--card))",
                    color: active ? ps.accentText : "hsl(var(--muted-foreground))",
                    fontFamily: fontApp,
                    fontSize: "0.68rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {FILTER_LABEL[f]}
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              gap: 10,
              overflowX: "auto",
              paddingBottom: 8,
              margin: "0 -4px",
              paddingLeft: 4,
              paddingRight: 4,
              scrollSnapType: "x mandatory",
              WebkitOverflowScrolling: "touch",
            }}
          >
            {wardrobeFiltered.map((w, wi) => {
              const inSlots = slots.includes(w.id);
              const catStyle = CAT_COLORS[w.cat];
              return (
                <motion.button
                  key={w.id}
                  type="button"
                  disabled={inSlots}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: inSlots ? 0.4 : 1, scale: 1 }}
                  transition={{ delay: Math.min(wi * 0.02, 0.15) }}
                  whileHover={!inSlots ? { y: -3 } : {}}
                  whileTap={!inSlots ? { scale: 0.97 } : {}}
                  onClick={() => addItem(w.id)}
                  style={{
                    flex: "0 0 auto",
                    width: 148,
                    scrollSnapAlign: "start",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 8,
                    padding: "14px 12px",
                    borderRadius: 16,
                    border: inSlots ? `2px solid ${ps.accent}` : "1px solid hsl(var(--border))",
                    background: inSlots ? ps.accentDim : "hsl(var(--card))",
                    cursor: inSlots ? "default" : "pointer",
                    boxShadow: inSlots ? `0 8px 24px ${ps.accent}22` : "0 4px 16px hsl(var(--foreground) / 0.04)",
                    textAlign: "left",
                  }}
                >
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: catStyle.dot,
                      boxShadow: `0 0 0 3px ${catStyle.pill}`,
                    }}
                  />
                  <span
                    style={{
                      fontFamily: fontApp,
                      fontSize: "0.8rem",
                      fontWeight: inSlots ? 800 : 600,
                      lineHeight: 1.35,
                      color: inSlots ? ps.accentText : "hsl(var(--foreground))",
                    }}
                  >
                    {w.label}
                  </span>
                  {inSlots && (
                    <span style={{ fontFamily: fontApp, fontSize: "0.6rem", fontWeight: 700, color: ps.accentText, letterSpacing: "0.06em" }}>
                      ON RAIL
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* CTA */}
      {phase === "pick" && (
        <motion.button
          type="button"
          disabled={!filled}
          whileHover={filled ? { y: -2 } : {}}
          onClick={submit}
          style={{
            width: "100%", padding: "15px", borderRadius: 14, border: "none",
            cursor: filled ? "pointer" : "not-allowed",
            fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem",
            background: filled ? ps.accent : "hsl(var(--muted) / 0.3)",
            color: filled ? "white" : "hsl(var(--muted-foreground))",
            boxShadow: filled ? `0 10px 32px ${ps.accent}44` : "none",
            transition: "box-shadow 0.2s, background 0.2s",
          }}
        >
          {filled ? "Walk in" : `${3 - slots.filter(Boolean).length} more move${3 - slots.filter(Boolean).length === 1 ? "" : "s"} needed`}
        </motion.button>
      )}

      {/* ── REVEAL ── */}
      <AnimatePresence>
        {phase === "reveal" && result && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 200, damping: 22 }}
            style={{ marginTop: 16 }}
          >
            {/* Door outcome card */}
            <div style={{
              borderRadius: 20, overflow: "hidden",
              border: `1.5px solid ${
                result.door === "open" ? "hsl(var(--success) / 0.45)" :
                result.door === "ajar" ? "hsl(var(--warning) / 0.45)" :
                "hsl(var(--destructive) / 0.45)"}`,
              marginBottom: 12,
            }}>
              {/* Outcome header */}
              <div style={{
                padding: "20px 20px 18px",
                background:
                  result.door === "open"  ? "hsl(var(--success) / 0.08)"    :
                  result.door === "ajar"  ? "hsl(var(--warning) / 0.07)"    :
                  "hsl(var(--destructive) / 0.07)",
                display: "flex", alignItems: "center", gap: 14,
                borderBottom: "1px solid hsl(var(--border))",
              }}>
                {/* Animated door icon */}
                <motion.div
                  initial={{ scale: 0.88 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18 }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    flexShrink: 0,
                    background: "hsl(var(--background))",
                    border: "1px solid hsl(var(--border))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {result.door === "open" ? (
                    <DoorOpen size={28} style={{ color: "hsl(var(--success))" }} strokeWidth={2} />
                  ) : result.door === "ajar" ? (
                    <DoorOpen size={28} style={{ color: "hsl(var(--warning))" }} strokeWidth={2} />
                  ) : (
                    <DoorClosed size={28} style={{ color: "hsl(var(--destructive))" }} strokeWidth={2} />
                  )}
                </motion.div>
                <div>
                  <div style={{
                    fontFamily: fontApp, fontWeight: 800, fontSize: "1.1rem",
                    color: "hsl(var(--foreground))", marginBottom: 4,
                  }}>
                    {result.door === "open" ? "They let you in" : result.door === "ajar" ? "Partial read" : "Wrong energy"}
                  </div>
                  <div style={{
                    fontFamily: fontApp, fontSize: "0.72rem",
                    color: "hsl(var(--muted-foreground))",
                  }}>
                    {ps.label} · {result.door === "open" ? "3/3 match" : result.door === "ajar" ? "2/3 match" : "0–1/3 match"}
                  </div>
                </div>
              </div>

              {/* Quote */}
              <div style={{ padding: "18px 20px", background: "hsl(var(--card))" }}>
                <p style={{
                  margin: "0 0 12px",
                  padding: "14px 16px",
                  borderRadius: 12,
                  background: "hsl(var(--muted) / 0.12)",
                  border: "1px solid hsl(var(--border))",
                  fontFamily: fontApp, fontSize: "0.9rem",
                  fontStyle: "italic", lineHeight: 1.6,
                  color: "hsl(var(--foreground))",
                }}>
                  {result.quote}
                </p>
                <p style={{
                  margin: 0,
                  fontFamily: fontApp, fontSize: "0.82rem",
                  lineHeight: 1.6, color: "hsl(var(--muted-foreground))",
                }}>
                  {result.why}
                </p>
              </div>
            </div>

            {/* Move breakdown */}
            <div style={{ marginBottom: 14 }}>
              <div style={{
                fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.14em",
                fontWeight: 800, color: "hsl(var(--muted-foreground))",
                textTransform: "uppercase", marginBottom: 8,
              }}>
                Breakdown
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {result.breakdown.map((b, bi) => {
                  const color =
                    b.status === "right"  ? "hsl(var(--success))"    :
                    b.status === "wrong"  ? "hsl(var(--destructive))" :
                    "hsl(var(--warning))";
                  return (
                    <motion.div
                      key={`${b.id}-${bi}`}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: bi * 0.05 }}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "11px 14px", borderRadius: 12,
                        border: `1px solid ${color}44`,
                        background: `${color}08`,
                      }}
                    >
                      {b.status === "right" ? (
                        <Check size={16} style={{ color, flexShrink: 0 }} strokeWidth={2.5} />
                      ) : b.status === "wrong" ? (
                        <X size={16} style={{ color, flexShrink: 0 }} strokeWidth={2.5} />
                      ) : (
                        <Minus size={16} style={{ color, flexShrink: 0 }} strokeWidth={2.5} />
                      )}
                      <div style={{ width: 6, height: 6, borderRadius: "50%", background: CAT_COLORS[wCat(b.id)].dot, flexShrink: 0 }} />
                      <span style={{ flex: 1, fontFamily: fontApp, fontSize: "0.84rem", color: "hsl(var(--foreground))" }}>
                        {wLabel(b.id)}
                      </span>
                      <span style={{
                        fontFamily: fontApp, fontSize: "0.58rem", fontWeight: 800,
                        letterSpacing: "0.1em", textTransform: "uppercase", color,
                      }}>
                        {b.status === "missed" ? "needed" : b.status}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={nextRound}
              style={{
                width: "100%", padding: "14px", borderRadius: 14,
                border: "1px solid hsl(var(--border))",
                cursor: "pointer", fontFamily: fontApp, fontWeight: 700,
                fontSize: "0.88rem",
                background: "hsl(var(--primary) / 0.1)",
                color: "hsl(var(--foreground))",
              }}
            >
              {rIdx >= rounds.length - 1 ? "See final results" : "Next buyer →"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}