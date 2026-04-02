"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Pin, DoorOpen, DoorClosed, Check, X, Minus, Shirt } from "lucide-react";
import type { DressingRoomScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockDressingRoomPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const WARDROBE: { id: string; label: string; cat: "content" | "pace" | "relationship" | "structure" }[] = [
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

type Cat = "content" | "pace" | "relationship" | "structure";

function categoryAccentVar(cat: Cat): string {
  if (cat === "content") return "--primary";
  if (cat === "pace") return "--sf-cat-pace";
  if (cat === "relationship") return "--sf-cat-relationship";
  return "--sf-cat-structure";
}

function categoryDotStyle(cat: Cat): { background: string; boxShadow?: string } {
  const v = categoryAccentVar(cat);
  const bg = v === "--primary" ? "hsl(var(--primary))" : `hsl(var(${v}))`;
  const ring = v === "--primary" ? "hsl(var(--primary) / 0.16)" : `hsl(var(${v}) / 0.16)`;
  return { background: bg, boxShadow: `0 0 0 2px ${ring}` };
}

const P_VARS: Record<WardrobePersonality, {
  label: string;
  accentVar: string;
  accentTextVar: string;
  headerBgVar: string;
}> = {
  driver:     { label: "Driver",     accentVar: "--sf-pers-driver-accent",     accentTextVar: "--sf-pers-driver-accent-text",     headerBgVar: "--sf-pers-driver-header-bg" },
  expressive: { label: "Expressive", accentVar: "--sf-pers-expressive-accent", accentTextVar: "--sf-pers-expressive-accent-text", headerBgVar: "--sf-pers-expressive-header-bg" },
  analytical: { label: "Analytical", accentVar: "--sf-pers-analytical-accent", accentTextVar: "--sf-pers-analytical-accent-text", headerBgVar: "--sf-pers-analytical-header-bg" },
  amiable:    { label: "Amiable",    accentVar: "--sf-pers-amiable-accent",    accentTextVar: "--sf-pers-amiable-accent-text",    headerBgVar: "--sf-pers-amiable-header-bg" },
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
    driver:     { open: { quote: "\u201cOkay \u2014 you\u2019re speaking my language. Let\u2019s go.\u201d", why: "All three moves signalled speed, outcomes, and respect for their time." }, ajar: { quote: "\u201cI\u2019ll hear you out. But get to the point fast.\u201d", why: "Two right moves bought patience, but the miss softened what should have stayed sharp." }, slam: { quote: "\u201cThis isn\u2019t the right energy. We\u2019re done.\u201d", why: "Rapport-building and vision read as delays. Every touch needs to signal direct value." } },
    expressive: { open: { quote: "\u201cYES. This is exactly the energy I needed.\u201d", why: "Vision, story, and validation hit every part of how Expressives process trust." }, ajar: { quote: "\u201cI love this direction \u2014 but what\u2019s the bigger story?\u201d", why: "Expressives need the full emotional arc before they fully commit." }, slam: { quote: "\u201cWhoa \u2014 I\u2019m still getting excited and you went cold.\u201d", why: "Data and process before vision kills an Expressive\u2019s momentum." } },
    analytical: { open: { quote: "\u201cGood. I appreciate you\u2019re not rushing me.\u201d", why: "Data, time, and ask-first told them you\u2019re here on their terms. That\u2019s the only way in." }, ajar: { quote: "\u201cAlright. But I\u2019ll need everything documented.\u201d", why: "Two right moves, but the miss introduced friction in their verification process." }, slam: { quote: "\u201cI still have twelve questions.\u201d", why: "Story and rapport without data feel like deflection." } },
    amiable:    { open: { quote: "\u201cThat\u2019s so refreshing. Most people just push me.\u201d", why: "Rapport, validation, and team inclusion told them: you\u2019re safe and no one will be steamrolled." }, ajar: { quote: "\u201cThat\u2019s nice \u2014 can we loop in my colleague?\u201d", why: "Warm but didn\u2019t go deep enough on team inclusion and validation." }, slam: { quote: "\u201cI\u2019m not sure I\u2019m ready for this yet.\u201d", why: "Speed without warmth reads as pressure." } },
  };
  return M[p][door];
}

export interface ActivityDressingRoomProps {
  screen: DressingRoomScreen;
  onComplete: (passed?: boolean) => void;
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
  const endNotifiedRef = useRef(false);

  useEffect(() => {
    if (!showEnd) {
      endNotifiedRef.current = false;
      return;
    }
    if (endNotifiedRef.current) return;
    endNotifiedRef.current = true;
    const total = scores.reduce((a, b) => a + b, 0);
    const max = rounds.length * 3;
    const pct = max > 0 ? Math.round((total / max) * 100) : 0;
    onComplete(pct >= 66);
  }, [showEnd, scores, rounds.length, onComplete]);

  const round  = rounds[rIdx];
  const ps     = P_VARS[round?.personality ?? "driver"];
  const filled = slots.every(Boolean);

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
  }

  if (showEnd) {
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    const pct   = Math.round((total / max) * 100);
    const ringColor = pct >= 75 ? "hsl(var(--success))" : pct >= 50 ? "hsl(var(--warning))" : "hsl(var(--destructive))";
    const verdict   = pct === 100 ? "Perfect read" : pct >= 75 ? "Sharp instincts" : pct >= 50 ? "Solid — keep refining" : "Replay and retry";
    return (
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        style={{ width: "100%", maxWidth: 480, margin: "0 auto", padding: "20px 14px 24px", boxSizing: "border-box" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.2em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 10 }}>
            Board closed
          </div>
          <div style={{ position: "relative", width: 100, height: 100, margin: "0 auto 12px" }}>
            <svg width="100" height="100" viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="50" cy="50" r="44" fill="none" stroke="hsl(var(--muted) / 0.3)" strokeWidth="4" />
              <motion.circle cx="50" cy="50" r="44" fill="none" stroke={ringColor} strokeWidth="4" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 44}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 44 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 44 * (1 - pct / 100) }}
                transition={{ duration: 1.1, ease: "easeOut", delay: 0.15 }} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.4rem", color: "hsl(var(--foreground))" }}>{pct}%</span>
            </div>
          </div>
          <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.15rem", color: "hsl(var(--foreground))", marginBottom: 4 }}>{verdict}</div>
          <div style={{ fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--muted-foreground))" }}>{total} / {max} style points</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
          {rounds.map((rr, i) => {
            const rps  = P_VARS[rr.personality];
            const pts  = scores[i] ?? 0;
            const door = pts === 3 ? "open" : pts === 2 ? "ajar" : "slam";
            const dc   = door === "open" ? "hsl(var(--success))" : door === "ajar" ? "hsl(var(--warning))" : "hsl(var(--destructive))";
            return (
              <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "11px 14px", borderRadius: 12,
                  border: "1px solid hsl(var(--border))",
                  background: "linear-gradient(135deg, hsl(var(--sf-dressing-cork-b) / 0.35) 0%, hsl(var(--card)) 100%)",
                }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: `hsl(var(${rps.accentVar}) / 0.12)`, border: `1px solid hsl(var(${rps.accentVar}) / 0.25)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: fontApp, fontWeight: 800, fontSize: "0.9rem", color: `hsl(var(${rps.accentTextVar}))` }}>
                  {rr.prospectName.charAt(0)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.84rem", color: "hsl(var(--foreground))" }}>{rr.prospectName}</div>
                  <div style={{ fontFamily: fontApp, fontSize: "0.64rem", color: `hsl(var(${rps.accentTextVar}))`, marginTop: 2 }}>{rps.label}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.82rem", color: dc }}>{pts}/3</span>
                  <div style={{ fontFamily: fontApp, fontSize: "0.55rem", color: dc, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    {door === "open" ? "In" : door === "ajar" ? "Partial" : "Closed"}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
        <p style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", textAlign: "center", margin: 0 }}>
          Use <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> in the bar below.
        </p>
      </motion.div>
    );
  }

  if (!round) return null;

  const corkBg = "linear-gradient(152deg, hsl(var(--sf-dressing-cork-a)) 0%, hsl(var(--sf-dressing-cork-b)) 100%)";

  return (
    <motion.div
      key={rIdx}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{
        width: "100%",
        maxWidth: 500,
        margin: "0 auto",
        padding: "8px 12px 12px",
        boxSizing: "border-box",
      }}
    >

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: fontApp, fontSize: "0.5rem", letterSpacing: "0.2em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            First impression board
          </div>
          <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.88rem", color: "hsl(var(--foreground))", marginTop: 2, lineHeight: 1.2 }}>
            Pin three moves before you knock
          </div>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {rounds.map((_, i) => (
            <div key={i} style={{
              width: 8, height: 8, borderRadius: "50%",
              background: i < rIdx ? "hsl(var(--success))" : i === rIdx ? `hsl(var(${ps.accentVar}))` : "hsl(var(--muted-foreground) / 0.2)",
            }} />
          ))}
        </div>
      </div>

      {/* Polaroid + clues — 3-column grid so nothing is clipped or needs horizontal scroll */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
        <motion.div
          style={{
            alignSelf: "flex-start",
            maxWidth: "100%",
            padding: "8px 8px 10px",
            borderRadius: 4,
            background: "hsl(var(--sf-dressing-polaroid))",
            border: "1px solid hsl(var(--sf-dressing-polaroid-border))",
            boxShadow: "0 8px 22px hsl(var(--foreground) / 0.1), 0 1px 0 hsl(var(--foreground) / 0.06)",
            transform: "rotate(-1deg)",
          }}
        >
          <div style={{
            height: 52,
            borderRadius: 2,
            marginBottom: 8,
            background: `linear-gradient(135deg, hsl(var(${ps.headerBgVar})) 0%, hsl(var(${ps.accentVar}) / 0.35) 100%)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: fontApp,
            fontWeight: 900,
            fontSize: "1.35rem",
            color: `hsl(var(${ps.accentTextVar}))`,
          }}>
            {round.prospectName.charAt(0)}
          </div>
          <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "0.8rem", color: "hsl(var(--sf-dressing-note-ink))", lineHeight: 1.2 }}>
            {round.prospectName}
          </div>
          <div style={{ fontFamily: fontApp, fontSize: "0.52rem", fontWeight: 800, letterSpacing: "0.1em", color: `hsl(var(${ps.accentVar}))`, textTransform: "uppercase", marginTop: 3 }}>
            {ps.label}
          </div>
          <div style={{ fontFamily: fontApp, fontSize: "0.62rem", color: "hsl(var(--sf-dressing-note-ink) / 0.8)", marginTop: 2, lineHeight: 1.3 }}>{round.role}</div>
        </motion.div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 6,
            width: "100%",
          }}
        >
          {round.cues.map((c, i) => (
            <div
              key={i}
              style={{
                minWidth: 0,
                padding: "7px 8px",
                borderRadius: 3,
                background: "hsl(var(--sf-dressing-note-bg))",
                border: "1px solid hsl(var(--sf-dressing-note-edge) / 0.35)",
                boxShadow: "1px 2px 0 hsl(var(--foreground) / 0.05)",
              }}
            >
              <div style={{ fontFamily: fontApp, fontSize: "0.45rem", fontWeight: 800, letterSpacing: "0.08em", color: "hsl(var(--sf-dressing-note-edge))", marginBottom: 4 }}>
                CLUE {i + 1}
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "0.65rem", lineHeight: 1.35, color: "hsl(var(--sf-dressing-note-ink))", wordBreak: "break-word" }}>{c}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Cork board + pinned slots */}
      <div style={{ borderRadius: 14, padding: "10px 10px 12px", marginBottom: 8, background: corkBg, border: "1px solid hsl(var(--border))", boxShadow: "inset 0 1px 0 hsl(var(--foreground) / 0.04)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, paddingLeft: 2 }}>
          <Pin size={12} style={{ color: `hsl(var(${ps.accentTextVar}))`, opacity: 0.9 }} />
          <span style={{ fontFamily: fontApp, fontSize: "0.48rem", letterSpacing: "0.12em", fontWeight: 800, color: "hsl(var(--foreground) / 0.75)", textTransform: "uppercase" }}>
            Your three pins
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
          {slots.map((slotId, i) => {
            const bd = phase === "reveal" && result ? result.breakdown.find(b => b.id === slotId) : null;
            const ring = bd?.status === "right" ? "hsl(var(--success))" : bd?.status === "wrong" ? "hsl(var(--destructive))" : slotId ? `hsl(var(${ps.accentVar}))` : "hsl(var(--foreground) / 0.15)";
            const bg = bd?.status === "right" ? "hsl(var(--success) / 0.12)" : bd?.status === "wrong" ? "hsl(var(--destructive) / 0.1)" : slotId ? "hsl(var(--card) / 0.92)" : "hsl(var(--foreground) / 0.04)";
            return (
              <motion.button key={i} type="button" disabled={!slotId || phase !== "pick"} onClick={() => slotId && removeSlot(i)}
                whileHover={slotId && phase === "pick" ? { scale: 1.03 } : {}}
                whileTap={slotId && phase === "pick" ? { scale: 0.97 } : {}}
                style={{
                  position: "relative",
                  minHeight: 68,
                  borderRadius: 10,
                  border: `2px ${slotId ? "solid" : "dashed"} ${ring}`,
                  background: bg,
                  cursor: slotId && phase === "pick" ? "pointer" : "default",
                  padding: "14px 4px 8px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                }}
              >
                <Pin size={12} style={{ position: "absolute", top: 5, color: `hsl(var(${ps.accentVar}))`, opacity: 0.85 }} />
                <span style={{ fontFamily: fontApp, fontSize: "0.48rem", fontWeight: 800, letterSpacing: "0.1em", color: "hsl(var(--foreground) / 0.45)", textTransform: "uppercase" }}>{i + 1}</span>
                {slotId ? (
                  <>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: bd?.status === "right" ? "hsl(var(--success))" : bd?.status === "wrong" ? "hsl(var(--destructive))" : categoryDotStyle(wCat(slotId) as Cat).background }} />
                    <span style={{ fontFamily: fontApp, fontSize: "0.58rem", fontWeight: 700, textAlign: "center", lineHeight: 1.25, color: "hsl(var(--foreground))", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", wordBreak: "break-word" }}>
                      {wLabel(slotId)}
                    </span>
                    {bd?.status === "right" && <Check size={12} style={{ color: "hsl(var(--success))" }} />}
                    {bd?.status === "wrong"  && <X size={12} style={{ color: "hsl(var(--destructive))" }} />}
                  </>
                ) : (
                  <span style={{ fontFamily: fontApp, fontSize: "0.62rem", color: "hsl(var(--foreground) / 0.35)", fontStyle: "italic" }}>Open</span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Wardrobe grid — no horizontal strip / inner scroll; flows in page with lesson main */}
      {phase === "pick" && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontFamily: fontApp, fontSize: "0.48rem", letterSpacing: "0.12em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <Shirt size={11} /> Pull from the rack
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: 5,
              width: "100%",
            }}
          >
            {WARDROBE.map((w) => {
              const inSlots = slots.includes(w.id);
              const catDot = categoryDotStyle(w.cat);
              return (
                <motion.button key={w.id} type="button" disabled={inSlots} onClick={() => addItem(w.id)}
                  whileTap={!inSlots ? { scale: 0.97 } : {}}
                  style={{
                    minWidth: 0,
                    padding: "7px 5px",
                    borderRadius: 8,
                    border: inSlots ? `2px solid hsl(var(${ps.accentVar}))` : "1px solid hsl(var(--border))",
                    background: inSlots ? `hsl(var(${ps.accentVar}) / 0.1)` : "hsl(var(--card))",
                    cursor: inSlots ? "default" : "pointer",
                    opacity: inSlots ? 0.45 : 1,
                    textAlign: "left",
                  }}
                >
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: catDot.background, marginBottom: 5 }} />
                  <div style={{ fontFamily: fontApp, fontSize: "0.58rem", fontWeight: 600, lineHeight: 1.2, color: "hsl(var(--foreground))", wordBreak: "break-word" }}>{w.label}</div>
                  {inSlots && <div style={{ fontFamily: fontApp, fontSize: "0.45rem", fontWeight: 800, color: `hsl(var(${ps.accentTextVar}))`, marginTop: 4, letterSpacing: "0.05em" }}>PINNED</div>}
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {phase === "pick" && (
        <motion.button type="button" disabled={!filled} whileHover={filled ? { y: -1 } : {}} onClick={submit}
          style={{
            width: "100%", padding: "10px 12px", borderRadius: 12, border: "none",
            cursor: filled ? "pointer" : "not-allowed",
            fontFamily: fontApp, fontWeight: 800, fontSize: "0.78rem", letterSpacing: "0.05em", textTransform: "uppercase",
            background: filled ? `hsl(var(${ps.accentVar}))` : "hsl(var(--muted) / 0.35)",
            color: filled ? "hsl(var(--primary-foreground))" : "hsl(var(--muted-foreground))",
            boxShadow: filled ? `0 4px 16px hsl(var(${ps.accentVar}) / 0.22)` : "none",
          }}
        >
          {filled ? "Knock on the door" : `${3 - slots.filter(Boolean).length} pin${3 - slots.filter(Boolean).length === 1 ? "" : "s"} left`}
        </motion.button>
      )}

      <AnimatePresence>
        {phase === "reveal" && result && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} style={{ marginTop: 14 }}>
            <div style={{
              borderRadius: 14, overflow: "hidden", marginBottom: 10,
              border: `1.5px solid ${result.door === "open" ? "hsl(var(--success) / 0.4)" : result.door === "ajar" ? "hsl(var(--warning) / 0.4)" : "hsl(var(--destructive) / 0.4)"}`,
            }}>
              <div style={{
                padding: "14px 16px",
                background: result.door === "open" ? "hsl(var(--success) / 0.08)" : result.door === "ajar" ? "hsl(var(--warning) / 0.07)" : "hsl(var(--destructive) / 0.08)",
                display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid hsl(var(--border))",
              }}>
                <div style={{ width: 48, height: 48, borderRadius: 12, flexShrink: 0, background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {result.door === "open" ? <DoorOpen size={24} style={{ color: "hsl(var(--success))" }} /> : result.door === "ajar" ? <DoorOpen size={24} style={{ color: "hsl(var(--warning))" }} /> : <DoorClosed size={24} style={{ color: "hsl(var(--destructive))" }} />}
                </div>
                <div>
                  <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1rem", color: "hsl(var(--foreground))", marginBottom: 2 }}>
                    {result.door === "open" ? "They open up" : result.door === "ajar" ? "Mixed signal" : "Door stays shut"}
                  </div>
                  <div style={{ fontFamily: fontApp, fontSize: "0.68rem", color: "hsl(var(--muted-foreground))" }}>
                    {ps.label} · {result.door === "open" ? "3/3" : result.door === "ajar" ? "2/3" : "0–1/3"}
                  </div>
                </div>
              </div>
              <div style={{ padding: "14px 16px", background: "hsl(var(--card))" }}>
                <p style={{ margin: "0 0 10px", padding: "11px 12px", borderRadius: 10, background: "hsl(var(--muted) / 0.12)", border: "1px solid hsl(var(--border))", fontFamily: fontApp, fontSize: "0.86rem", fontStyle: "italic", lineHeight: 1.55, color: "hsl(var(--foreground))" }}>
                  {result.quote}
                </p>
                <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.78rem", lineHeight: 1.55, color: "hsl(var(--muted-foreground))" }}>{result.why}</p>
              </div>
            </div>

            <div style={{ marginBottom: 10 }}>
              <div style={{ fontFamily: fontApp, fontSize: "0.48rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 6 }}>Scorecard</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {result.breakdown.map((b, bi) => {
                  const c = b.status === "right" ? "hsl(var(--success))" : b.status === "wrong" ? "hsl(var(--destructive))" : "hsl(var(--warning))";
                  const rowBorder = b.status === "right" ? "hsl(var(--success) / 0.25)" : b.status === "wrong" ? "hsl(var(--destructive) / 0.25)" : "hsl(var(--warning) / 0.25)";
                  const rowBg = b.status === "right" ? "hsl(var(--success) / 0.05)" : b.status === "wrong" ? "hsl(var(--destructive) / 0.05)" : "hsl(var(--warning) / 0.05)";
                  return (
                    <div key={`${b.id}-${bi}`} style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 11px", borderRadius: 10, border: `1px solid ${rowBorder}`, background: rowBg }}>
                      {b.status === "right" ? <Check size={14} style={{ color: c, flexShrink: 0 }} /> : b.status === "wrong" ? <X size={14} style={{ color: c, flexShrink: 0 }} /> : <Minus size={14} style={{ color: c, flexShrink: 0 }} />}
                      <div style={{ width: 5, height: 5, borderRadius: "50%", background: categoryDotStyle(wCat(b.id) as Cat).background, flexShrink: 0 }} />
                      <span style={{ flex: 1, fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--foreground))" }}>{wLabel(b.id)}</span>
                      <span style={{ fontFamily: fontApp, fontSize: "0.54rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: c }}>
                        {b.status === "missed" ? "needed" : b.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button type="button" onClick={nextRound}
              style={{ width: "100%", padding: "12px", borderRadius: 12, border: "1px solid hsl(var(--border))", cursor: "pointer", fontFamily: fontApp, fontWeight: 700, fontSize: "0.84rem", background: "hsl(var(--primary) / 0.1)", color: "hsl(var(--foreground))" }}>
              {rIdx >= rounds.length - 1 ? "See final results" : "Next buyer"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
