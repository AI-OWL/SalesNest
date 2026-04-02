"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DoorOpen, DoorClosed, X, CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import type { DressingRoomScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockDressingRoomPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const WARDROBE: { id: string; label: string; icon: string }[] = [
  { id: "lead_data",   label: "Lead with data",          icon: "📊" },
  { id: "open_story",  label: "Open with a story",        icon: "📖" },
  { id: "ask_pitch",   label: "Ask before you pitch",     icon: "🎯" },
  { id: "match_pace",  label: "Match their pace",         icon: "⏱" },
  { id: "give_control",label: "Give them control",        icon: "🎮" },
  { id: "rapport",     label: "Build rapport first",      icon: "🤝" },
  { id: "vision",      label: "Paint the vision",         icon: "🚀" },
  { id: "challenge",   label: "Challenge them gently",    icon: "⚡" },
  { id: "validate",    label: "Validate their feelings",  icon: "💬" },
  { id: "team",        label: "Include their team",       icon: "👥" },
  { id: "proof",       label: "Bring social proof",       icon: "✅" },
  { id: "time",        label: "Give them time",           icon: "🌿" },
];

// Personality accent colors using CSS vars + specific hues
const P_STYLES: Record<WardrobePersonality, {
  label: string;
  emoji: string;
  accentHsl: string;
  bgGradient: string;
  pillBg: string;
  pillColor: string;
}> = {
  driver:     { label: "Driver",     emoji: "🏎️", accentHsl: "hsl(12 90% 55%)",    bgGradient: "linear-gradient(145deg, hsl(12 80% 30% / 0.2), hsl(var(--card)))",     pillBg: "hsl(12 80% 30% / 0.2)",   pillColor: "hsl(12 80% 70%)" },
  expressive: { label: "Expressive", emoji: "🎤", accentHsl: "hsl(280 70% 60%)",   bgGradient: "linear-gradient(145deg, hsl(280 60% 25% / 0.2), hsl(var(--card)))",    pillBg: "hsl(280 60% 25% / 0.2)",  pillColor: "hsl(280 70% 78%)" },
  analytical: { label: "Analytical", emoji: "🔬", accentHsl: "hsl(210 80% 55%)",   bgGradient: "linear-gradient(145deg, hsl(210 70% 22% / 0.2), hsl(var(--card)))",    pillBg: "hsl(210 70% 22% / 0.2)",  pillColor: "hsl(210 80% 70%)" },
  amiable:    { label: "Amiable",    emoji: "🌊", accentHsl: "hsl(160 60% 45%)",   bgGradient: "linear-gradient(145deg, hsl(160 50% 20% / 0.2), hsl(var(--card)))",    pillBg: "hsl(160 50% 20% / 0.2)",  pillColor: "hsl(160 60% 65%)" },
};

function labelFor(id: string) { return WARDROBE.find(w => w.id === id)?.label ?? id; }
function iconFor(id: string)  { return WARDROBE.find(w => w.id === id)?.icon ?? ""; }

function scoreOutfit(picked: string[], correct: [string, string, string]) {
  const setC = new Set(correct);
  const match = picked.filter(p => setC.has(p)).length;
  if (match === 3) return { door: "open" as const, pts: 3 };
  if (match === 2) return { door: "ajar" as const, pts: 2 };
  return { door: "slam" as const, pts: match };
}

function reactionCopy(personality: WardrobePersonality, door: "open" | "ajar" | "slam") {
  const map: Record<WardrobePersonality, Record<"open" | "ajar" | "slam", { quote: string; why: string }>> = {
    driver: {
      open: { quote: "\u201cOkay \u2014 you\u2019re speaking my language. Let\u2019s keep going.\u201d", why: "All three moves signalled speed, outcomes, and respect for their time. Drivers open up when they feel like you\u2019re on their level from the first word." },
      ajar: { quote: "\u201cI\u2019ll hear you out. But get to the point fast.\u201d", why: "Two right moves bought you patience, but the miss softened an approach that should have stayed sharp. Drivers need every touch to feel direct." },
      slam: { quote: "\u201cThis isn\u2019t the right energy. We\u2019re done.\u201d", why: "When you walk into a Driver\u2019s room with the wrong approach, they close immediately. They read rapport-building and vision as a waste of their time." },
    },
    expressive: {
      open: { quote: "\u201cYES. This is exactly the energy I needed. Tell me everything.\u201d", why: "Vision, story, and validation hit every part of how Expressives process trust. They felt understood and inspired at exactly the same moment." },
      ajar: { quote: "\u201cI love this direction \u2014 but what\u2019s the bigger story here?\u201d", why: "Close \u2014 but Expressives need the full emotional arc before they fully commit. One move wasn\u2019t quite big-picture enough." },
      slam: { quote: "\u201cWhoa \u2014 I\u2019m still just getting excited and you went cold.\u201d", why: "Data and process before the vision kills an Expressive\u2019s momentum immediately. They need to feel the possibility before any business talk enters the room." },
    },
    analytical: {
      open: { quote: "\u201cGood. I appreciate that you\u2019re not rushing me.\u201d", why: "Data, time, and ask-first energy sent one clear message: you\u2019re here on their terms, not yours. That\u2019s the only way an Analytical opens." },
      ajar: { quote: "\u201cAlright. But I\u2019ll need everything documented before we go further.\u201d", why: "Two right moves, but the miss introduced a friction point in their verification process. Analyticals need all three to feel safe." },
      slam: { quote: "\u201cI still have twelve questions.\u201d", why: "Story, vision, and rapport without data feel like deflection to an Analytical. They\u2019re trying to verify \u2014 don\u2019t interrupt that process." },
    },
    amiable: {
      open: { quote: "\u201cOh, that\u2019s so refreshing. Most people just push me.\u201d", why: "Rapport, validation, and team inclusion together told this Amiable: you\u2019re safe, seen, and no one will be steamrolled. The door flew open." },
      ajar: { quote: "\u201cThat\u2019s nice \u2014 can we loop in my colleague too?\u201d", why: "You were warm but didn\u2019t go deep enough on either validation or team inclusion. Amiables need all three before they fully trust." },
      slam: { quote: "\u201cI\u2019m not sure I\u2019m ready for this yet.\u201d", why: "Speed and data without warmth reads as pressure to an Amiable. They close quietly when they feel pushed \u2014 which is the worst outcome because they won\u2019t tell you why." },
    },
  };
  return map[personality][door];
}

export interface ActivityDressingRoomProps {
  screen: DressingRoomScreen;
  onComplete: () => void;
}

export function ActivityDressingRoom({ screen, onComplete }: ActivityDressingRoomProps) {
  const rounds = useMemo(
    () => (screen.payload?.rounds?.length ? screen.payload.rounds! : mockDressingRoomPayload.rounds!),
    [screen.payload?.rounds],
  );

  const [rIdx, setRIdx] = useState(0);
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null]);
  const [phase, setPhase] = useState<"pick" | "reveal">("pick");
  const [result, setResult] = useState<{
    door: "open" | "ajar" | "slam";
    breakdown: { id: string; status: "right" | "wrong" | "missed" }[];
    quote: string;
    why: string;
  } | null>(null);
  const [roundScores, setRoundScores] = useState<number[]>([]);
  const [showEnd, setShowEnd] = useState(false);

  const round = rounds[rIdx];
  const pStyle = P_STYLES[round?.personality ?? "driver"];
  const filled = slots.every(Boolean);

  function addToSlot(itemId: string) {
    if (phase !== "pick") return;
    if (slots.includes(itemId)) return;
    const empty = slots.findIndex(s => s === null);
    if (empty < 0) return;
    setSlots(prev => { const n = [...prev]; n[empty] = itemId; return n; });
  }

  function clearSlot(i: number) {
    if (phase !== "pick") return;
    setSlots(prev => { const n = [...prev]; n[i] = null; return n; });
  }

  function walkIn() {
    if (!filled || !round) return;
    const picked = slots.filter(Boolean) as string[];
    const { door, pts } = scoreOutfit(picked, round.correctItemIds);
    const correctSet = new Set(round.correctItemIds);
    const pickedSet = new Set(picked);
    const breakdown: { id: string; status: "right" | "wrong" | "missed" }[] = [
      ...picked.map(id => ({ id, status: correctSet.has(id) ? "right" as const : "wrong" as const })),
      ...round.correctItemIds.filter(id => !pickedSet.has(id)).map(id => ({ id, status: "missed" as const })),
    ];
    const { quote, why } = reactionCopy(round.personality, door);
    setResult({ door, breakdown, quote, why });
    setRoundScores(s => [...s, pts]);
    setPhase("reveal");
  }

  function nextRound() {
    if (rIdx >= rounds.length - 1) { setShowEnd(true); return; }
    setRIdx(i => i + 1);
    setSlots([null, null, null]);
    setPhase("pick");
    setResult(null);
  }

  /* ── END SCREEN ── */
  if (showEnd) {
    const total = roundScores.reduce((a, b) => a + b, 0);
    const max = rounds.length * 3;
    const pct = Math.round((total / max) * 100);
    const msgMap: Record<number, string> = { 0: "Back to the rack", 1: "One door cracked", 2: "Two doors opened", 3: "Almost there", 4: "Sharp read — all doors opened" };
    const endMsg = pct === 100 ? "Perfect read — all doors opened" : pct >= 75 ? "Sharp instincts" : pct >= 50 ? "Getting there" : "The wardrobe needs work";

    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          flex: 1, padding: "28px 16px 100px",
          maxWidth: 520, margin: "0 auto", width: "100%",
          background: "radial-gradient(ellipse 80% 50% at 50% -5%, hsl(var(--primary) / 0.1), transparent 55%)",
        }}
      >
        {/* Score circle */}
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 16 }}
            style={{
              width: 96, height: 96, margin: "0 auto 16px",
              borderRadius: "50%",
              background: "hsl(var(--card))",
              border: `5px solid ${pct >= 75 ? "hsl(var(--success))" : pct >= 50 ? "hsl(var(--warning))" : "hsl(var(--destructive))"}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: `0 0 32px ${pct >= 75 ? "hsl(var(--success) / 0.2)" : "hsl(var(--destructive) / 0.15)"}`,
            }}
          >
            <span style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.4rem", color: "hsl(var(--foreground))" }}>
              {pct}%
            </span>
          </motion.div>
          <h2 style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.3rem", color: "hsl(var(--foreground))", margin: "0 0 6px" }}>
            Dressing room debrief
          </h2>
          <p style={{ fontFamily: fontApp, fontSize: "0.88rem", color: "hsl(var(--muted-foreground))", margin: 0 }}>
            {endMsg} · {total}/{max} style points
          </p>
        </div>

        {/* Round breakdown */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
          {rounds.map((rr, i) => {
            const ps = P_STYLES[rr.personality];
            const pts = roundScores[i] ?? 0;
            const doorResult = pts === 3 ? "open" : pts === 2 ? "ajar" : "slam";
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.07 }}
                style={{
                  padding: "14px 16px", borderRadius: 14,
                  border: "1px solid hsl(var(--border))",
                  background: "linear-gradient(135deg, hsl(var(--card)), hsl(var(--muted) / 0.15))",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: "1.4rem" }}>{ps.emoji}</span>
                  <div>
                    <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem", color: "hsl(var(--foreground))" }}>{rr.prospectName}</div>
                    <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>{ps.label}</div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {doorResult === "open"
                    ? <DoorOpen size={18} style={{ color: "hsl(var(--success))" }} />
                    : doorResult === "ajar"
                      ? <DoorOpen size={18} style={{ color: "hsl(var(--warning))", opacity: 0.7 }} />
                      : <DoorClosed size={18} style={{ color: "hsl(var(--destructive))" }} />
                  }
                  <span style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1rem", color: "hsl(var(--primary))" }}>
                    {pts}/3
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -2, boxShadow: "0 12px 32px hsl(var(--primary) / 0.25)" }}
          whileTap={{ scale: 0.98 }}
          onClick={onComplete}
          style={{
            width: "100%", padding: "15px", borderRadius: 14, border: "none",
            cursor: "pointer", fontFamily: fontApp, fontWeight: 800,
            fontSize: "0.9rem",
            background: "linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.85))",
            color: "hsl(var(--primary-foreground))",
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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        flex: 1, padding: "12px 14px 100px",
        width: "100%", maxWidth: 680, margin: "0 auto",
        background: `radial-gradient(ellipse 80% 40% at 80% 10%, ${pStyle.accentHsl.replace("hsl(", "hsl(").replace(")", " / 0.06)")}, transparent)`,
        overflowY: "auto",
      }}
    >
      {/* Header bar */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 16, padding: "10px 14px",
        borderRadius: 14, border: "1px solid hsl(var(--border))",
        background: "hsl(var(--card))",
        boxShadow: "0 4px 16px hsl(var(--foreground) / 0.04)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: pStyle.pillBg, border: `1px solid ${pStyle.accentHsl}40`,
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1rem",
          }}>
            {pStyle.emoji}
          </div>
          <div>
            <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
              Dressing Room
            </div>
            <div style={{ fontFamily: fontApp, fontSize: "0.88rem", fontWeight: 700, color: "hsl(var(--foreground))" }}>
              Door {rIdx + 1} of {rounds.length}
            </div>
          </div>
        </div>
        {/* Progress dots */}
        <div style={{ display: "flex", gap: 6 }}>
          {rounds.map((_, i) => (
            <div key={i} style={{
              width: i === rIdx ? 22 : 8, height: 6, borderRadius: 99,
              background: i < rIdx ? "hsl(var(--success))" : i === rIdx ? pStyle.accentHsl : "hsl(var(--muted) / 0.4)",
              boxShadow: i === rIdx ? `0 0 8px ${pStyle.accentHsl}` : "none",
              transition: "all 0.3s",
            }} />
          ))}
        </div>
      </div>

      {/* Two-column: prospect card + outfit slots */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 18 }}>

        {/* LEFT — Prospect card */}
        <div style={{
          borderRadius: 18, overflow: "hidden",
          border: `1px solid ${pStyle.accentHsl}30`,
          background: pStyle.bgGradient,
          boxShadow: `0 8px 32px ${pStyle.accentHsl}10`,
        }}>
          {/* Accent top stripe */}
          <div style={{ height: 3, background: pStyle.accentHsl }} />
          <div style={{ padding: "16px" }}>
            {/* Avatar + name */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <div style={{
                width: 50, height: 50, borderRadius: 14, flexShrink: 0,
                background: pStyle.pillBg,
                border: `1px solid ${pStyle.accentHsl}40`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "1.5rem",
              }}>
                {pStyle.emoji}
              </div>
              <div>
                <div style={{
                  display: "inline-block", fontFamily: fontApp, fontSize: "0.6rem",
                  letterSpacing: "0.08em", fontWeight: 800,
                  padding: "3px 9px", borderRadius: 99,
                  background: pStyle.pillBg, color: pStyle.pillColor,
                  marginBottom: 5, textTransform: "uppercase",
                }}>
                  {pStyle.label}
                </div>
                <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1rem", color: "hsl(var(--foreground))", lineHeight: 1.2 }}>
                  {round.prospectName}
                </div>
                <div style={{ fontFamily: fontApp, fontSize: "0.74rem", color: "hsl(var(--muted-foreground))", marginTop: 3 }}>
                  {round.role}
                </div>
              </div>
            </div>

            {/* Cues */}
            <div style={{ fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", marginBottom: 10, textTransform: "uppercase" }}>
              Cues
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
              {round.cues.map((c, i) => (
                <li key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                  <span style={{ width: 5, height: 5, borderRadius: "50%", background: pStyle.accentHsl, flexShrink: 0, marginTop: 6 }} />
                  <span style={{ fontFamily: fontApp, fontSize: "0.78rem", lineHeight: 1.55, color: "hsl(var(--foreground) / 0.88)" }}>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* RIGHT — Outfit slots */}
        <div style={{
          borderRadius: 18, overflow: "hidden",
          border: "1px solid hsl(var(--border))",
          background: "linear-gradient(160deg, hsl(var(--muted) / 0.2), hsl(var(--card)))",
        }}>
          <div style={{ padding: "14px 14px 10px" }}>
            <div style={{ fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", marginBottom: 12, textTransform: "uppercase" }}>
              Your outfit — pick 3
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {slots.map((s, i) => {
                const isResult = phase === "reveal" && result;
                let slotClass: "right" | "wrong" | "missed" | null = null;
                if (isResult && s) {
                  const bd = result?.breakdown.find(b => b.id === s);
                  slotClass = bd?.status ?? null;
                }
                const slotBorderColor = slotClass === "right"
                  ? "hsl(var(--success))"
                  : slotClass === "wrong"
                    ? "hsl(var(--destructive))"
                    : s ? pStyle.accentHsl : "hsl(var(--border))";
                return (
                  <motion.div
                    key={i}
                    layout
                    style={{
                      minHeight: 52, borderRadius: 12,
                      border: s ? `1.5px solid ${slotBorderColor}` : "1.5px dashed hsl(var(--border))",
                      background: slotClass === "right"
                        ? "hsl(var(--success) / 0.08)"
                        : slotClass === "wrong"
                          ? "hsl(var(--destructive) / 0.08)"
                          : s ? "hsl(var(--card))" : "hsl(var(--muted) / 0.06)",
                      display: "flex", alignItems: "center", padding: "0 12px",
                      gap: 10, cursor: s && phase === "pick" ? "pointer" : "default",
                      transition: "border-color 0.25s, background 0.25s",
                      boxShadow: s && !slotClass ? `0 2px 12px ${pStyle.accentHsl}10` : "none",
                    }}
                    onClick={() => s && clearSlot(i)}
                  >
                    <span style={{
                      width: 24, height: 24, borderRadius: 7, flexShrink: 0,
                      background: s ? pStyle.pillBg : "hsl(var(--muted) / 0.3)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: fontApp, fontSize: "0.65rem", fontWeight: 900,
                      color: s ? pStyle.pillColor : "hsl(var(--muted-foreground))",
                    }}>
                      {i + 1}
                    </span>
                    {s ? (
                      <>
                        <span style={{ fontSize: "1rem" }}>{iconFor(s)}</span>
                        <span style={{ fontFamily: fontApp, fontSize: "0.8rem", fontWeight: 600, color: "hsl(var(--foreground))", flex: 1, lineHeight: 1.3 }}>
                          {labelFor(s)}
                        </span>
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          {slotClass === "right" && <CheckCircle2 size={14} style={{ color: "hsl(var(--success))" }} />}
                          {slotClass === "wrong" && <XCircle size={14} style={{ color: "hsl(var(--destructive))" }} />}
                          {phase === "pick" && <X size={13} style={{ color: "hsl(var(--muted-foreground))", opacity: 0.5 }} />}
                        </span>
                      </>
                    ) : (
                      <span style={{ fontFamily: fontApp, fontSize: "0.76rem", color: "hsl(var(--muted-foreground))", fontStyle: "italic" }}>
                        Empty hanger
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Wardrobe */}
      <div style={{ marginBottom: 16 }}>
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12,
        }}>
          <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.14em", fontWeight: 800, color: "hsl(var(--muted-foreground))", textTransform: "uppercase" }}>
            Wardrobe — tap to dress
          </div>
          <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
            {slots.filter(Boolean).length} / 3 picked
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {WARDROBE.map((w, wi) => {
            const inSlots = slots.includes(w.id);
            const isCorrectReveal = phase === "reveal" && result?.breakdown.find(b => b.id === w.id)?.status === "right";
            const isMissedReveal = phase === "reveal" && result?.breakdown.find(b => b.id === w.id)?.status === "missed";
            const isWrongReveal = phase === "reveal" && result?.breakdown.find(b => b.id === w.id)?.status === "wrong";
            const disabled = phase !== "pick" || inSlots;

            return (
              <motion.button
                key={w.id}
                type="button"
                disabled={disabled}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: wi * 0.018 }}
                whileHover={!disabled ? { y: -3, boxShadow: `0 8px 20px ${pStyle.accentHsl}15` } : {}}
                whileTap={!disabled ? { scale: 0.97 } : {}}
                onClick={() => addToSlot(w.id)}
                style={{
                  padding: "11px 10px",
                  borderRadius: 12,
                  border: isCorrectReveal
                    ? "1.5px solid hsl(var(--success) / 0.6)"
                    : isMissedReveal
                      ? "1.5px solid hsl(var(--warning) / 0.6)"
                      : isWrongReveal
                        ? "1.5px solid hsl(var(--destructive) / 0.6)"
                        : inSlots
                          ? `1.5px solid ${pStyle.accentHsl}50`
                          : "1px solid hsl(var(--border))",
                  background: isCorrectReveal
                    ? "hsl(var(--success) / 0.1)"
                    : isMissedReveal
                      ? "hsl(var(--warning) / 0.08)"
                      : isWrongReveal
                        ? "hsl(var(--destructive) / 0.08)"
                        : inSlots
                          ? pStyle.pillBg
                          : "linear-gradient(180deg, hsl(var(--card)), hsl(var(--muted) / 0.1))",
                  cursor: disabled ? "default" : "pointer",
                  opacity: phase === "reveal" && !isCorrectReveal && !isMissedReveal && !isWrongReveal && !inSlots ? 0.25 : 1,
                  display: "flex", flexDirection: "column", alignItems: "center",
                  gap: 5, minHeight: 62, justifyContent: "center",
                  transition: "all 0.2s",
                }}
              >
                <span style={{ fontSize: "1.2rem" }}>{w.icon}</span>
                <span style={{
                  fontFamily: fontApp, fontSize: "0.7rem", lineHeight: 1.3,
                  textAlign: "center",
                  color: isCorrectReveal
                    ? "hsl(var(--success))"
                    : isMissedReveal
                      ? "hsl(var(--warning))"
                      : isWrongReveal
                        ? "hsl(var(--destructive))"
                        : inSlots ? pStyle.pillColor : "hsl(var(--foreground))",
                  fontWeight: inSlots ? 600 : 400,
                }}>
                  {w.label}
                </span>
                {isMissedReveal && (
                  <AlertCircle size={12} style={{ color: "hsl(var(--warning))" }} />
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Walk in button */}
      {phase === "pick" && (
        <motion.button
          type="button"
          disabled={!filled}
          whileHover={filled ? { scale: 1.01, boxShadow: `0 14px 36px ${pStyle.accentHsl}25` } : {}}
          whileTap={filled ? { scale: 0.99 } : {}}
          onClick={walkIn}
          style={{
            width: "100%", padding: "17px", borderRadius: 14, border: "none",
            cursor: filled ? "pointer" : "not-allowed",
            fontFamily: fontApp, fontWeight: 900, letterSpacing: "0.12em", fontSize: "0.85rem",
            background: filled
              ? `linear-gradient(135deg, ${pStyle.accentHsl}, ${pStyle.accentHsl.replace("hsl(", "hsl(").replace(")", " / 0.75)")})`
              : "hsl(var(--muted) / 0.4)",
            color: filled ? "hsl(var(--foreground))" : "hsl(var(--muted-foreground))",
            boxShadow: filled ? `0 8px 28px ${pStyle.accentHsl}20` : "none",
            transition: "all 0.3s",
          }}
        >
          {filled ? "WALK IN" : `Pick ${3 - slots.filter(Boolean).length} more item${3 - slots.filter(Boolean).length === 1 ? "" : "s"}`}
        </motion.button>
      )}

      {/* Reaction card */}
      <AnimatePresence>
        {phase === "reveal" && result && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            style={{
              marginTop: 16, borderRadius: 20,
              border: "1px solid hsl(var(--border))",
              overflow: "hidden", background: "hsl(var(--card))",
              boxShadow: "0 16px 48px hsl(var(--foreground) / 0.1)",
            }}
          >
            {/* Door header */}
            <div style={{
              padding: "18px 20px",
              background: result.door === "open"
                ? "linear-gradient(135deg, hsl(var(--success) / 0.15), transparent)"
                : result.door === "ajar"
                  ? "linear-gradient(135deg, hsl(var(--warning) / 0.12), transparent)"
                  : "linear-gradient(135deg, hsl(var(--destructive) / 0.15), transparent)",
              borderBottom: "1px solid hsl(var(--border))",
              display: "flex", alignItems: "center", gap: 14,
            }}>
              <motion.div
                initial={result.door === "slam" ? { rotate: -12, x: -4 } : { scale: 0.8 }}
                animate={{ rotate: 0, scale: 1, x: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 14 }}
                style={{
                  width: 58, height: 58, borderRadius: 16, flexShrink: 0,
                  background: "hsl(var(--card))", border: "1px solid hsl(var(--border))",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                {result.door === "open"
                  ? <DoorOpen size={32} style={{ color: "hsl(var(--success))" }} />
                  : result.door === "ajar"
                    ? <DoorOpen size={32} style={{ color: "hsl(var(--warning))" }} />
                    : <DoorClosed size={32} style={{ color: "hsl(var(--destructive))" }} />
                }
              </motion.div>
              <div>
                <div style={{ fontFamily: fontApp, fontWeight: 900, fontSize: "1.1rem", color: "hsl(var(--foreground))" }}>
                  {result.door === "open" ? "Door swings open" : result.door === "ajar" ? "Door cracks open" : "Door slams shut"}
                </div>
                <div style={{ fontFamily: fontApp, fontSize: "0.74rem", color: "hsl(var(--muted-foreground))", marginTop: 4 }}>
                  {pStyle.label} · {result.door === "open" ? "3/3 — perfect outfit" : result.door === "ajar" ? "2/3 — close" : "0–1/3 — needs work"}
                </div>
              </div>
            </div>

            {/* Quote + why */}
            <div style={{ padding: "18px 20px 20px" }}>
              <p style={{
                margin: "0 0 12px",
                fontFamily: fontApp, fontSize: "0.94rem", fontStyle: "italic",
                lineHeight: 1.65, color: "hsl(var(--foreground))",
                padding: "14px 16px", borderRadius: 12,
                background: "hsl(var(--muted) / 0.2)", border: "1px solid hsl(var(--border))",
              }}>
                {result.quote}
              </p>
              <p style={{ margin: "0 0 18px", fontFamily: fontApp, fontSize: "0.84rem", lineHeight: 1.65, color: "hsl(var(--muted-foreground))" }}>
                {result.why}
              </p>

              {/* Breakdown */}
              <div style={{ fontFamily: fontApp, fontSize: "0.55rem", letterSpacing: "0.12em", fontWeight: 800, color: "hsl(var(--muted-foreground))", marginBottom: 10, textTransform: "uppercase" }}>
                Outfit breakdown
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {result.breakdown.map((b, bi) => (
                  <motion.div
                    key={`${b.id}-${bi}`}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: bi * 0.06 }}
                    style={{
                      padding: "10px 14px", borderRadius: 11,
                      display: "flex", alignItems: "center", gap: 10,
                      border: b.status === "right"
                        ? "1px solid hsl(var(--success) / 0.4)"
                        : b.status === "wrong"
                          ? "1px solid hsl(var(--destructive) / 0.4)"
                          : "1px dashed hsl(var(--warning) / 0.5)",
                      background: b.status === "right"
                        ? "hsl(var(--success) / 0.08)"
                        : b.status === "wrong"
                          ? "hsl(var(--destructive) / 0.07)"
                          : "hsl(var(--warning) / 0.07)",
                    }}
                  >
                    {b.status === "right"
                      ? <CheckCircle2 size={15} style={{ color: "hsl(var(--success))", flexShrink: 0 }} />
                      : b.status === "wrong"
                        ? <XCircle size={15} style={{ color: "hsl(var(--destructive))", flexShrink: 0 }} />
                        : <AlertCircle size={15} style={{ color: "hsl(var(--warning))", flexShrink: 0 }} />
                    }
                    <span style={{ fontSize: "0.9rem" }}>{iconFor(b.id)}</span>
                    <span style={{
                      fontFamily: fontApp, fontSize: "0.82rem",
                      color: b.status === "right"
                        ? "hsl(var(--success))"
                        : b.status === "wrong"
                          ? "hsl(var(--destructive))"
                          : "hsl(var(--warning))",
                      flex: 1,
                    }}>
                      {labelFor(b.id)}
                    </span>
                    <span style={{
                      fontFamily: fontApp, fontSize: "0.6rem", letterSpacing: "0.08em",
                      fontWeight: 800, textTransform: "uppercase",
                      color: b.status === "right"
                        ? "hsl(var(--success) / 0.7)"
                        : b.status === "wrong"
                          ? "hsl(var(--destructive) / 0.7)"
                          : "hsl(var(--warning) / 0.7)",
                    }}>
                      {b.status === "missed" ? "needed" : b.status}
                    </span>
                  </motion.div>
                ))}
              </div>

              {/* Next button */}
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={nextRound}
                style={{
                  marginTop: 18, width: "100%", padding: "14px",
                  borderRadius: 12,
                  border: "1px solid hsl(var(--border))",
                  cursor: "pointer", fontFamily: fontApp, fontWeight: 800,
                  fontSize: "0.86rem",
                  background: "linear-gradient(180deg, hsl(var(--primary) / 0.12), hsl(var(--primary) / 0.05))",
                  color: "hsl(var(--foreground))",
                }}
              >
                {rIdx >= rounds.length - 1 ? "See final results" : "Next door"}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}