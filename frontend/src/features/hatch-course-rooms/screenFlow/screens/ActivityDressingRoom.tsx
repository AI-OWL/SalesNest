"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DoorOpen, DoorClosed, Check, X, Minus } from "lucide-react";
import type { DressingRoomScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockDressingRoomPayload } from "../screenFlowMockData";

const f = "var(--font-app)";

// ── Wardrobe items ────────────────────────────────────────────────────────────
const WARDROBE: { id: string; label: string; cat: "content"|"pace"|"relationship"|"structure" }[] = [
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

// ── Personality CSS vars (matching global theme) ──────────────────────────────
const P_VARS: Record<WardrobePersonality, { label: string; accentVar: string; accentTextVar: string; headerBgVar: string }> = {
  driver:     { label: "Driver",     accentVar: "--sf-pers-driver-accent",     accentTextVar: "--sf-pers-driver-accent-text",     headerBgVar: "--sf-pers-driver-header-bg" },
  expressive: { label: "Expressive", accentVar: "--sf-pers-expressive-accent", accentTextVar: "--sf-pers-expressive-accent-text", headerBgVar: "--sf-pers-expressive-header-bg" },
  analytical: { label: "Analytical", accentVar: "--sf-pers-analytical-accent", accentTextVar: "--sf-pers-analytical-accent-text", headerBgVar: "--sf-pers-analytical-header-bg" },
  amiable:    { label: "Amiable",    accentVar: "--sf-pers-amiable-accent",    accentTextVar: "--sf-pers-amiable-accent-text",    headerBgVar: "--sf-pers-amiable-header-bg" },
};

// ── Category dot colour ───────────────────────────────────────────────────────
const CAT_VAR: Record<string, string> = {
  content:      "--primary",
  pace:         "--sf-cat-pace",
  relationship: "--sf-cat-relationship",
  structure:    "--sf-cat-structure",
};
function catColor(cat: string) {
  const v = CAT_VAR[cat] ?? "--primary";
  return v === "--primary" ? "hsl(var(--primary))" : `hsl(var(${v}))`;
}

function wLabel(id: string) { return WARDROBE.find(w => w.id === id)?.label ?? id; }
function wCat(id: string)   { return WARDROBE.find(w => w.id === id)?.cat   ?? "content"; }

function score(picked: string[], correct: [string,string,string]) {
  const s = new Set(correct);
  const m = picked.filter(p => s.has(p)).length;
  return m === 3 ? "open" : m === 2 ? "ajar" : "slam";
}

function reaction(p: WardrobePersonality, door: "open"|"ajar"|"slam"): { quote: string; why: string } {
  const M: Record<WardrobePersonality, Record<"open"|"ajar"|"slam", {quote:string;why:string}>> = {
    driver:     { open: { quote: "\u201cOkay \u2014 you\u2019re speaking my language. Let\u2019s go.\u201d", why: "All three moves signalled speed, outcomes, and respect for their time. Drivers open up when they feel like you\u2019re on their level." }, ajar: { quote: "\u201cI\u2019ll hear you out. But get to the point fast.\u201d", why: "Two right moves bought patience, but the miss softened an approach that should have stayed sharp." }, slam: { quote: "\u201cThis isn\u2019t the right energy. We\u2019re done.\u201d", why: "Rapport-building and vision read as delays. Every touch needs to signal direct value." } },
    expressive: { open: { quote: "\u201cYES. This is exactly the energy I needed.\u201d", why: "Vision, story, and validation hit every part of how Expressives process trust. They felt understood and inspired at the same moment." }, ajar: { quote: "\u201cI love this direction \u2014 but what\u2019s the bigger story?\u201d", why: "Expressives need the full emotional arc before they fully commit." }, slam: { quote: "\u201cWhoa \u2014 I\u2019m still getting excited and you went cold.\u201d", why: "Data and process before vision kills an Expressive\u2019s momentum." } },
    analytical: { open: { quote: "\u201cGood. I appreciate you\u2019re not rushing me.\u201d", why: "Data, time, and ask-first sent one message: you\u2019re here on their terms. That\u2019s the only way an Analytical opens." }, ajar: { quote: "\u201cAlright. But I\u2019ll need everything documented.\u201d", why: "Two right moves, but the miss introduced friction in their verification process." }, slam: { quote: "\u201cI still have twelve questions.\u201d", why: "Story and rapport without data feel like deflection to an Analytical." } },
    amiable:    { open: { quote: "\u201cThat\u2019s so refreshing. Most people just push me.\u201d", why: "Rapport, validation, and team inclusion told this Amiable: you\u2019re safe and no one will be steamrolled." }, ajar: { quote: "\u201cThat\u2019s nice \u2014 can we loop in my colleague?\u201d", why: "Warm but didn\u2019t go deep enough on team inclusion and validation." }, slam: { quote: "\u201cI\u2019m not sure I\u2019m ready for this yet.\u201d", why: "Speed without warmth reads as pressure. Amiables close quietly \u2014 which is the worst outcome." } },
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
  const [slots,   setSlots]   = useState<(string|null)[]>([null, null, null]);
  const [phase,   setPhase]   = useState<"pick"|"reveal">("pick");
  const [result,  setResult]  = useState<{
    door: "open"|"ajar"|"slam";
    breakdown: { id: string; status: "right"|"wrong"|"missed" }[];
    quote: string;
    why: string;
  } | null>(null);
  const [scores,  setScores]  = useState<number[]>([]);
  const [showEnd, setShowEnd] = useState(false);
  const notified = useRef(false);

  useEffect(() => {
    if (!showEnd) { notified.current = false; return; }
    if (notified.current) return;
    notified.current = true;
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    onComplete(max > 0 ? (total / max) >= 0.66 : false);
  }, [showEnd, scores, rounds.length, onComplete]);

  const round  = rounds[rIdx];
  const pv     = P_VARS[round?.personality ?? "driver"];
  const filled = slots.every(Boolean);
  const picked = slots.filter(Boolean).length;

  function addItem(id: string) {
    if (phase !== "pick" || slots.includes(id)) return;
    const e = slots.findIndex(s => s === null); if (e < 0) return;
    setSlots(p => { const n = [...p]; n[e] = id; return n; });
  }
  function removeSlot(i: number) {
    if (phase !== "pick") return;
    setSlots(p => { const n = [...p]; n[i] = null; return n; });
  }
  function submit() {
    if (!filled || !round) return;
    const p2   = slots.filter(Boolean) as string[];
    const door = score(p2, round.correctItemIds);
    const cs = new Set(round.correctItemIds); const ps2 = new Set(p2);
    const breakdown: { id: string; status: "right"|"wrong"|"missed" }[] = [
      ...p2.map(id => ({ id, status: cs.has(id) ? "right" as const : "wrong" as const })),
      ...round.correctItemIds.filter(id => !ps2.has(id)).map(id => ({ id, status: "missed" as const })),
    ];
    const { quote, why } = reaction(round.personality, door);
    setResult({ door, breakdown, quote, why });
    setScores(s => [...s, door === "open" ? 3 : door === "ajar" ? 2 : 0]);
    setPhase("reveal");
  }
  function nextRound() {
    if (rIdx >= rounds.length - 1) { setShowEnd(true); return; }
    setRIdx(i => i + 1); setSlots([null, null, null]); setPhase("pick"); setResult(null);
  }

  // ── END SCREEN ─────────────────────────────────────────────────────────────
  if (showEnd) {
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    const pct   = Math.round((total / max) * 100);
    const ring  = pct >= 75 ? "hsl(var(--success))" : pct >= 50 ? "hsl(var(--warning))" : "hsl(var(--destructive))";
    const label = pct === 100 ? "Perfect read" : pct >= 75 ? "Sharp instincts" : pct >= 50 ? "Solid — keep refining" : "Replay and retry";
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
        style={{ width: "100%", maxWidth: 520, margin: "0 auto", padding: "28px 20px 32px", boxSizing: "border-box" }}>
        {/* Score ring */}
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ position: "relative", width: 96, height: 96, margin: "0 auto 14px" }}>
            <svg width="96" height="96" viewBox="0 0 96 96" style={{ transform: "rotate(-90deg)" }}>
              <circle cx="48" cy="48" r="42" fill="none" stroke="hsl(var(--muted) / 0.28)" strokeWidth="5" />
              <motion.circle cx="48" cy="48" r="42" fill="none" stroke={ring} strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 42}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - pct / 100) }}
                transition={{ duration: 1.1, ease: "easeOut", delay: 0.15 }} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontFamily: f, fontWeight: 800, fontSize: "1.4rem", color: "hsl(var(--foreground))" }}>{pct}%</span>
            </div>
          </div>
          <div style={{ fontFamily: f, fontWeight: 800, fontSize: "1.1rem", color: "hsl(var(--foreground))", marginBottom: 4 }}>{label}</div>
          <div style={{ fontFamily: f, fontSize: "0.76rem", color: "hsl(var(--muted-foreground))" }}>{total} / {max} style points</div>
        </div>
        {/* Round recap */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
          {rounds.map((rr, i) => {
            const rp  = P_VARS[rr.personality];
            const pts = scores[i] ?? 0;
            const door = pts === 3 ? "open" : pts === 2 ? "ajar" : "slam";
            const dc  = door === "open" ? "hsl(var(--success))" : door === "ajar" ? "hsl(var(--warning))" : "hsl(var(--destructive))";
            return (
              <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", borderRadius: 14, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}>
                <div style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0, background: `hsl(var(${rp.accentVar}) / 0.14)`, border: `1px solid hsl(var(${rp.accentVar}) / 0.28)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: f, fontWeight: 800, fontSize: "1rem", color: `hsl(var(${rp.accentTextVar}))` }}>
                  {rr.prospectName.charAt(0)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: f, fontWeight: 700, fontSize: "0.88rem", color: "hsl(var(--foreground))" }}>{rr.prospectName}</div>
                  <div style={{ fontFamily: f, fontSize: "0.66rem", color: `hsl(var(${rp.accentTextVar}))`, marginTop: 2 }}>{rp.label}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: f, fontWeight: 800, fontSize: "0.88rem", color: dc }}>{pts}/3</div>
                  <div style={{ fontFamily: f, fontSize: "0.58rem", color: dc, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    {door === "open" ? "In" : door === "ajar" ? "Partial" : "Closed"}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
        <p style={{ fontFamily: f, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", textAlign: "center", margin: 0 }}>
          Tap <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to move on.
        </p>
      </motion.div>
    );
  }

  if (!round) return null;

  // Derived colour shortcuts from CSS vars
  const accent      = `hsl(var(${pv.accentVar}))`;
  const accentText  = `hsl(var(${pv.accentTextVar}))`;
  const accentDim   = `hsl(var(${pv.accentVar}) / 0.1)`;
  const accentBorder= `hsl(var(${pv.accentVar}) / 0.3)`;

  const doorColor   = result
    ? result.door === "open" ? "hsl(var(--success))"
    : result.door === "ajar" ? "hsl(var(--warning))"
    : "hsl(var(--destructive))"
    : accent;

  return (
    <motion.div key={rIdx} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}
      style={{ width: "100%", maxWidth: 520, margin: "0 auto", padding: "16px 18px 100px", boxSizing: "border-box", overflowY: "auto" }}>

      {/* ── TOP ROW: label + progress dots ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <div>
          <div style={{ fontFamily: f, fontSize: "0.48rem", letterSpacing: "0.18em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            Dressing Room · {rIdx + 1} / {rounds.length}
          </div>
          <div style={{ fontFamily: f, fontWeight: 800, fontSize: "0.9rem", color: "hsl(var(--foreground))", marginTop: 3 }}>
            Pick three moves before you walk in
          </div>
        </div>
        <div style={{ display: "flex", gap: 5 }}>
          {rounds.map((_, i) => (
            <motion.div key={i} animate={{ scale: i === rIdx ? 1.1 : 1 }}
              style={{ width: 8, height: 8, borderRadius: "50%", background: i < rIdx ? "hsl(var(--success))" : i === rIdx ? accent : "hsl(var(--muted-foreground) / 0.2)" }} />
          ))}
        </div>
      </div>

      {/* ── PROSPECT CARD — full width, no polaroid nonsense ── */}
      <div style={{ borderRadius: 18, overflow: "hidden", border: `1px solid ${accentBorder}`, marginBottom: 14, boxShadow: `0 10px 32px hsl(var(${pv.accentVar}) / 0.12)` }}>
        {/* Coloured header */}
        <div style={{ background: `linear-gradient(135deg, hsl(var(${pv.headerBgVar})) 0%, hsl(var(${pv.accentVar}) / 0.35) 100%)`, padding: "18px 20px", position: "relative", overflow: "hidden" }}>
          {/* Decorative circle */}
          <div style={{ position: "absolute", right: -28, top: -28, width: 120, height: 120, borderRadius: "50%", background: `hsl(var(${pv.accentVar}) / 0.12)`, pointerEvents: "none" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 14, position: "relative" }}>
            {/* Avatar */}
            <div style={{ width: 52, height: 52, borderRadius: 14, flexShrink: 0, background: `hsl(var(${pv.accentVar}) / 0.28)`, border: `1.5px solid hsl(var(${pv.accentVar}) / 0.55)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: f, fontWeight: 900, fontSize: "1.3rem", color: accentText }}>
              {round.prospectName.charAt(0)}
            </div>
            <div>
              {/* Personality pill */}
              <div style={{ display: "inline-block", marginBottom: 6, padding: "2px 9px", borderRadius: 99, background: `hsl(var(${pv.accentVar}) / 0.24)`, border: `1px solid hsl(var(${pv.accentVar}) / 0.48)`, fontFamily: f, fontSize: "0.58rem", fontWeight: 800, letterSpacing: "0.1em", color: accentText, textTransform: "uppercase" }}>
                {pv.label}
              </div>
              <div style={{ fontFamily: f, fontWeight: 900, fontSize: "1.05rem", color: "hsl(0 0% 97%)", lineHeight: 1.2 }}>{round.prospectName}</div>
              <div style={{ fontFamily: f, fontSize: "0.72rem", color: `${accentText}bb`, marginTop: 3 }}>{round.role}</div>
            </div>
            <div style={{ marginLeft: "auto", fontFamily: f, fontWeight: 700, fontSize: "0.65rem", color: `${accentText}77` }}>
              {rIdx + 1}/{rounds.length}
            </div>
          </div>
        </div>

        {/* Clues — vertical list, full width, every word legible */}
        <div style={{ background: "hsl(var(--card))", padding: "14px 18px" }}>
          <div style={{ fontFamily: f, fontSize: "0.5rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 10 }}>
            Clues from their world
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {round.cues.map((c, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 13px", borderRadius: 11, background: accentDim, border: `1px solid ${accentBorder}` }}>
                <div style={{ width: 20, height: 20, borderRadius: 6, flexShrink: 0, background: `hsl(var(${pv.accentVar}) / 0.24)`, border: `1px solid hsl(var(${pv.accentVar}) / 0.44)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: f, fontWeight: 800, fontSize: "0.62rem", color: accentText }}>
                  {i + 1}
                </div>
                <span style={{ fontFamily: f, fontSize: "0.82rem", lineHeight: 1.52, color: "hsl(var(--foreground) / 0.92)" }}>{c}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* ── OUTFIT SLOTS ── */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9 }}>
          <div style={{ fontFamily: f, fontSize: "0.5rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            Your outfit — tap slot to remove
          </div>
          <div style={{ fontFamily: f, fontSize: "0.62rem", fontWeight: 700, color: "hsl(var(--muted-foreground))" }}>
            <span style={{ color: picked === 3 ? accent : "hsl(var(--foreground))", fontWeight: 800 }}>{picked}</span>/3
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {slots.map((slotId, i) => {
            const bd = phase === "reveal" && result ? result.breakdown.find(b => b.id === slotId) : null;
            const bc = bd?.status === "right" ? "hsl(var(--success))"    : bd?.status === "wrong" ? "hsl(var(--destructive))"  : slotId ? accent            : "hsl(var(--border))";
            const bg = bd?.status === "right" ? "hsl(var(--success) / 0.07)" : bd?.status === "wrong" ? "hsl(var(--destructive) / 0.07)" : slotId ? accentDim : "hsl(var(--muted) / 0.06)";
            return (
              <motion.button key={i} type="button" disabled={!slotId || phase !== "pick"} onClick={() => slotId && removeSlot(i)}
                whileTap={slotId && phase === "pick" ? { scale: 0.96 } : {}}
                style={{ minHeight: 86, borderRadius: 13, border: `${slotId ? "1.5px solid" : "1px dashed"} ${bc}`, background: bg, cursor: slotId && phase === "pick" ? "pointer" : "default", padding: "12px 8px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, transition: "border-color 0.18s, background 0.18s" }}>
                <span style={{ fontFamily: f, fontSize: "0.5rem", fontWeight: 800, letterSpacing: "0.1em", color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
                  {i + 1}
                </span>
                {slotId ? (
                  <>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: bd?.status === "right" ? "hsl(var(--success))" : bd?.status === "wrong" ? "hsl(var(--destructive))" : catColor(wCat(slotId)) }} />
                    <span style={{ fontFamily: f, fontSize: "0.7rem", fontWeight: 700, textAlign: "center", lineHeight: 1.28, color: "hsl(var(--foreground))", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {wLabel(slotId)}
                    </span>
                    {bd?.status === "right" && <Check size={13} style={{ color: "hsl(var(--success))" }} />}
                    {bd?.status === "wrong"  && <X     size={13} style={{ color: "hsl(var(--destructive))" }} />}
                  </>
                ) : (
                  <span style={{ fontFamily: f, fontSize: "0.66rem", color: "hsl(var(--muted-foreground) / 0.42)", fontStyle: "italic" }}>Empty</span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* ── WARDROBE GRID — 3 columns, all 12 items visible, no scroll ── */}
      {phase === "pick" && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontFamily: f, fontSize: "0.5rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 9 }}>
            Wardrobe — tap to add
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 }}>
            {WARDROBE.map((w) => {
              const inSlots = slots.includes(w.id);
              return (
                <motion.button key={w.id} type="button" disabled={inSlots} onClick={() => addItem(w.id)}
                  whileHover={!inSlots ? { y: -2 } : {}}
                  whileTap={!inSlots ? { scale: 0.97 } : {}}
                  style={{ padding: "11px 10px", borderRadius: 11, border: inSlots ? `1.5px solid ${accent}` : "1px solid hsl(var(--border))", background: inSlots ? accentDim : "hsl(var(--card))", cursor: inSlots ? "default" : "pointer", opacity: inSlots ? 0.42 : 1, textAlign: "left", transition: "all 0.14s" }}>
                  <div style={{ width: 7, height: 7, borderRadius: "50%", background: catColor(w.cat), marginBottom: 6, boxShadow: `0 0 0 2px ${catColor(w.cat)}22` }} />
                  <div style={{ fontFamily: f, fontSize: "0.74rem", fontWeight: inSlots ? 700 : 500, lineHeight: 1.3, color: inSlots ? accentText : "hsl(var(--foreground))" }}>
                    {w.label}
                  </div>
                  {inSlots && (
                    <div style={{ fontFamily: f, fontSize: "0.48rem", fontWeight: 800, color: accentText, marginTop: 4, letterSpacing: "0.06em" }}>SELECTED</div>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── WALK IN CTA ── */}
      {phase === "pick" && (
        <motion.button type="button" disabled={!filled} whileHover={filled ? { y: -1 } : {}} onClick={submit}
          style={{ width: "100%", padding: "14px", borderRadius: 13, border: "none", cursor: filled ? "pointer" : "not-allowed", fontFamily: f, fontWeight: 800, fontSize: "0.86rem", letterSpacing: "0.04em", textTransform: "uppercase", background: filled ? accent : "hsl(var(--muted) / 0.28)", color: filled ? "hsl(var(--primary-foreground))" : "hsl(var(--muted-foreground))", boxShadow: filled ? `0 6px 20px hsl(var(${pv.accentVar}) / 0.28)` : "none", transition: "all 0.18s" }}>
          {filled ? "Walk in" : `${3 - picked} move${3 - picked === 1 ? "" : "s"} still needed`}
        </motion.button>
      )}

      {/* ── REVEAL ── */}
      <AnimatePresence>
        {phase === "reveal" && result && (
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 22 }}
            style={{ marginTop: 14 }}>

            {/* Outcome card */}
            <div style={{ borderRadius: 18, overflow: "hidden", marginBottom: 12, border: `1.5px solid ${doorColor.replace(")", " / 0.42)")}` }}>
              {/* Header row */}
              <div style={{ padding: "16px 18px", background: result.door === "open" ? "hsl(var(--success) / 0.08)" : result.door === "ajar" ? "hsl(var(--warning) / 0.07)" : "hsl(var(--destructive) / 0.08)", display: "flex", alignItems: "center", gap: 13, borderBottom: "1px solid hsl(var(--border))" }}>
                <div style={{ width: 50, height: 50, borderRadius: 13, flexShrink: 0, background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {result.door === "open" ? <DoorOpen  size={26} style={{ color: "hsl(var(--success))" }} /> : result.door === "ajar" ? <DoorOpen size={26} style={{ color: "hsl(var(--warning))" }} /> : <DoorClosed size={26} style={{ color: "hsl(var(--destructive))" }} />}
                </div>
                <div>
                  <div style={{ fontFamily: f, fontWeight: 800, fontSize: "1.05rem", color: "hsl(var(--foreground))", marginBottom: 2 }}>
                    {result.door === "open" ? "They open up" : result.door === "ajar" ? "Mixed signal" : "Door stays shut"}
                  </div>
                  <div style={{ fontFamily: f, fontSize: "0.68rem", color: "hsl(var(--muted-foreground))" }}>
                    {pv.label} · {result.door === "open" ? "3/3 match" : result.door === "ajar" ? "2/3 match" : "0–1/3 match"}
                  </div>
                </div>
              </div>
              {/* Quote + explanation */}
              <div style={{ padding: "16px 18px", background: "hsl(var(--card))" }}>
                <p style={{ margin: "0 0 10px", padding: "12px 14px", borderRadius: 11, background: "hsl(var(--muted) / 0.12)", border: "1px solid hsl(var(--border))", fontFamily: f, fontSize: "0.88rem", fontStyle: "italic", lineHeight: 1.56, color: "hsl(var(--foreground))" }}>
                  {result.quote}
                </p>
                <p style={{ margin: 0, fontFamily: f, fontSize: "0.8rem", lineHeight: 1.58, color: "hsl(var(--muted-foreground))" }}>{result.why}</p>
              </div>
            </div>

            {/* Scorecard */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontFamily: f, fontSize: "0.5rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase", marginBottom: 8 }}>
                Scorecard
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {result.breakdown.map((b, bi) => {
                  const c  = b.status === "right" ? "hsl(var(--success))" : b.status === "wrong" ? "hsl(var(--destructive))" : "hsl(var(--warning))";
                  const bg = b.status === "right" ? "hsl(var(--success) / 0.06)" : b.status === "wrong" ? "hsl(var(--destructive) / 0.06)" : "hsl(var(--warning) / 0.06)";
                  const bd = b.status === "right" ? "hsl(var(--success) / 0.26)" : b.status === "wrong" ? "hsl(var(--destructive) / 0.26)" : "hsl(var(--warning) / 0.26)";
                  return (
                    <motion.div key={`${b.id}-${bi}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: bi * 0.05 }}
                      style={{ display: "flex", alignItems: "center", gap: 9, padding: "10px 13px", borderRadius: 11, border: `1px solid ${bd}`, background: bg }}>
                      {b.status === "right" ? <Check  size={14} style={{ color: c, flexShrink: 0 }} strokeWidth={2.5} />
                      : b.status === "wrong" ? <X     size={14} style={{ color: c, flexShrink: 0 }} strokeWidth={2.5} />
                      :                         <Minus size={14} style={{ color: c, flexShrink: 0 }} strokeWidth={2.5} />}
                      <div style={{ width: 6, height: 6, borderRadius: "50%", background: catColor(wCat(b.id)), flexShrink: 0 }} />
                      <span style={{ flex: 1, fontFamily: f, fontSize: "0.82rem", color: "hsl(var(--foreground))" }}>{wLabel(b.id)}</span>
                      <span style={{ fontFamily: f, fontSize: "0.56rem", fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: c }}>
                        {b.status === "missed" ? "needed" : b.status}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            <button type="button" onClick={nextRound}
              style={{ width: "100%", padding: "13px", borderRadius: 12, border: "1px solid hsl(var(--border))", cursor: "pointer", fontFamily: f, fontWeight: 700, fontSize: "0.86rem", background: "hsl(var(--primary) / 0.09)", color: "hsl(var(--foreground))" }}>
              {rIdx >= rounds.length - 1 ? "See final results" : "Next buyer →"}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}