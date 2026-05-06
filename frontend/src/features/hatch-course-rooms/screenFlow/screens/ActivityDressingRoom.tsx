"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DoorOpen, DoorClosed, Check, X, Minus, Sparkles } from "lucide-react";
import type { DressingRoomScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockDressingRoomPayload } from "../screenFlowMockData";
import { cn } from "@/lib/utils";

const f = "var(--font-app)";

const WARDROBE: {
  id: string;
  label: string;
  cat: "content" | "pace" | "relationship" | "structure";
  emoji: string;
  desc: string;
}[] = [
  { id: "lead_data",    label: "Lead with data",       cat: "content",      emoji: "📊", desc: "Open with stats and proof points" },
  { id: "open_story",   label: "Open with a story",    cat: "content",      emoji: "📖", desc: "Hook them emotionally before the pitch" },
  { id: "ask_pitch",    label: "Ask before you pitch", cat: "structure",    emoji: "🎯", desc: "Let them talk first, then match" },
  { id: "match_pace",   label: "Match their pace",     cat: "pace",         emoji: "⚡", desc: "Mirror their energy and speed" },
  { id: "give_control", label: "Give them control",    cat: "pace",         emoji: "🎛️", desc: "Let them set the agenda" },
  { id: "rapport",      label: "Build rapport first",  cat: "relationship", emoji: "🤝", desc: "Warm up before business" },
  { id: "vision",       label: "Paint the vision",     cat: "content",      emoji: "🎨", desc: "Show what success looks like" },
  { id: "challenge",    label: "Challenge them gently",cat: "structure",    emoji: "💡", desc: "Push them to think differently" },
  { id: "validate",     label: "Validate their feelings",cat:"relationship",emoji: "💬", desc: "Acknowledge before moving forward" },
  { id: "team",         label: "Include their team",   cat: "relationship", emoji: "👥", desc: "Bring others into the conversation" },
  { id: "proof",        label: "Bring social proof",   cat: "content",      emoji: "🏆", desc: "Share relevant wins and case studies" },
  { id: "time",         label: "Give them time",       cat: "pace",         emoji: "⏳", desc: "Don't rush — let decisions breathe" },
];

const WARDROBE_FILTERS: { id: string; label: string }[] = [
  { id: "all",          label: "All" },
  { id: "content",      label: "Content" },
  { id: "pace",         label: "Pace" },
  { id: "relationship", label: "Trust" },
  { id: "structure",    label: "Structure" },
];

const P_VARS: Record<
  WardrobePersonality,
  { label: string; accentVar: string; accentTextVar: string; headerBgVar: string; emoji: string }
> = {
  driver:     { label: "Driver",     accentVar: "--sf-pers-driver-accent",     accentTextVar: "--sf-pers-driver-accent-text",     headerBgVar: "--sf-pers-driver-header-bg",     emoji: "⚡" },
  expressive: { label: "Expressive", accentVar: "--sf-pers-expressive-accent", accentTextVar: "--sf-pers-expressive-accent-text", headerBgVar: "--sf-pers-expressive-header-bg", emoji: "✦" },
  analytical: { label: "Analytical", accentVar: "--sf-pers-analytical-accent", accentTextVar: "--sf-pers-analytical-accent-text", headerBgVar: "--sf-pers-analytical-header-bg", emoji: "📐" },
  amiable:    { label: "Amiable",    accentVar: "--sf-pers-amiable-accent",    accentTextVar: "--sf-pers-amiable-accent-text",    headerBgVar: "--sf-pers-amiable-header-bg",    emoji: "🌿" },
};

/** Enhanced category chips with vibrant colors */
const CAT_META: Record<string, { color: string; bg: string; glow: string; label: string }> = {
  content:      { color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.12)", glow: "rgba(139, 92, 246, 0.3)", label: "Content" },
  pace:         { color: "#f59e0b", bg: "rgba(245, 158, 11, 0.12)", glow: "rgba(245, 158, 11, 0.3)", label: "Pace" },
  relationship: { color: "#10b981", bg: "rgba(16, 185, 129, 0.12)", glow: "rgba(16, 185, 129, 0.3)", label: "Trust" },
  structure:    { color: "#3b82f6", bg: "rgba(59, 130, 246, 0.12)", glow: "rgba(59, 130, 246, 0.3)", label: "Structure" },
};

function catColor(cat: string) { return CAT_META[cat]?.color ?? "#8b5cf6"; }
function catBg(cat: string)    { return CAT_META[cat]?.bg    ?? "rgba(139, 92, 246, 0.12)"; }
function catGlow(cat: string)  { return CAT_META[cat]?.glow  ?? "rgba(139, 92, 246, 0.3)"; }
function catLabel(cat: string) { return CAT_META[cat]?.label ?? cat; }
function wLabel(id: string)    { return WARDROBE.find(w => w.id === id)?.label ?? id; }
function wCat(id: string)      { return WARDROBE.find(w => w.id === id)?.cat ?? "content"; }
function wEmoji(id: string)    { return WARDROBE.find(w => w.id === id)?.emoji ?? "👔"; }

function score(picked: string[], correct: [string, string, string]): "open" | "ajar" | "slam" {
  const s = new Set(correct);
  const m = picked.filter(p => s.has(p)).length;
  return m === 3 ? "open" : m === 2 ? "ajar" : "slam";
}

function reaction(p: WardrobePersonality, door: "open" | "ajar" | "slam"): { quote: string; why: string } {
  const M: Record<WardrobePersonality, Record<"open"|"ajar"|"slam", { quote: string; why: string }>> = {
    driver: {
      open:  { quote: "\u201cOkay \u2014 you\u2019re speaking my language. Let\u2019s go.\u201d", why: "All three moves signalled speed, outcomes, and respect for their time. Drivers open up when they feel like you\u2019re on their level." },
      ajar:  { quote: "\u201cI\u2019ll hear you out. But get to the point fast.\u201d",           why: "Two right moves bought patience, but the miss softened an approach that should have stayed sharp." },
      slam:  { quote: "\u201cThis isn\u2019t the right energy. We\u2019re done.\u201d",           why: "Rapport-building and vision read as delays. Every touch needs to signal direct value." },
    },
    expressive: {
      open:  { quote: "\u201cYES. This is exactly the energy I needed.\u201d",                    why: "Vision, story, and validation hit every part of how Expressives process trust. They felt understood and inspired at the same moment." },
      ajar:  { quote: "\u201cI love this direction \u2014 but what\u2019s the bigger story?\u201d", why: "Expressives need the full emotional arc before they fully commit." },
      slam:  { quote: "\u201cWhoa \u2014 I\u2019m still getting excited and you went cold.\u201d", why: "Data and process before vision kills an Expressive\u2019s momentum." },
    },
    analytical: {
      open:  { quote: "\u201cGood. I appreciate you\u2019re not rushing me.\u201d",               why: "Data, time, and ask-first sent one message: you\u2019re here on their terms. That\u2019s the only way an Analytical opens." },
      ajar:  { quote: "\u201cAlright. But I\u2019ll need everything documented.\u201d",           why: "Two right moves, but the miss introduced friction in their verification process." },
      slam:  { quote: "\u201cI still have twelve questions.\u201d",                              why: "Story and rapport without data feel like deflection to an Analytical." },
    },
    amiable: {
      open:  { quote: "\u201cThat\u2019s so refreshing. Most people just push me.\u201d",        why: "Rapport, validation, and team inclusion told this Amiable: you\u2019re safe and no one will be steamrolled." },
      ajar:  { quote: "\u201cThat\u2019s nice \u2014 can we loop in my colleague?\u201d",        why: "Warm but didn\u2019t go deep enough on team inclusion and validation." },
      slam:  { quote: "\u201cI\u2019m not sure I\u2019m ready for this yet.\u201d",              why: "Speed without warmth reads as pressure. Amiables close quietly \u2014 which is the worst outcome." },
    },
  };
  return M[p][door];
}

// ── Floating reaction emoji that pops above character ──────────────
function FloatingReaction({ emoji, onDone }: { emoji: string; onDone: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 0, scale: 0.5 }}
      animate={{ opacity: [0, 1, 1, 0], y: -50, scale: [0.5, 1.3, 1, 0.8] }}
      transition={{ duration: 1.6, times: [0, 0.15, 0.6, 1] }}
      onAnimationComplete={onDone}
      className="pointer-events-none absolute -top-10 left-1/2 z-20 -translate-x-1/2 text-3xl drop-shadow-lg"
      style={{ filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.3))" }}
    >
      {emoji}
    </motion.div>
  );
}

// ── Illustrated dressing-room scene ────────────────────────────────
function DressingRoomScene({
  prospectInitials,
  accentVar,
  headerBgVar,
  filledCount,
  reactionEmoji,
  onReactionDone,
}: {
  prospectInitials: string;
  accentVar: string;
  headerBgVar: string;
  filledCount: number;
  reactionEmoji: string | null;
  onReactionDone: () => void;
}) {
  const accent = `hsl(var(${accentVar}))`;
  const torsoColors = [
    "hsl(var(--muted))", 
    `linear-gradient(135deg, ${accent}, hsl(var(${accentVar}) / 0.7))`,
    `linear-gradient(135deg, ${accent}, hsl(var(${accentVar}) / 0.5))`
  ];

  return (
    <div
      className="relative mb-4 overflow-hidden rounded-2xl shadow-lg"
      style={{
        background: `linear-gradient(170deg, hsl(var(${headerBgVar}) / 0.5) 0%, hsl(var(${accentVar}) / 0.12) 100%)`,
        border: `1px solid hsl(var(${accentVar}) / 0.25)`,
        height: 180,
        boxShadow: `0 4px 12px hsl(var(${accentVar}) / 0.15)`,
      }}
    >
      {/* Wallpaper dots */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage: `radial-gradient(circle, hsl(var(${accentVar}) / 0.35) 1.5px, transparent 1.5px)`,
          backgroundSize: "20px 20px",
        }}
      />

      {/* Mirror — left side with enhanced reflection */}
      <div
        className="absolute left-4 top-4 flex items-center justify-center overflow-hidden"
        style={{
          width: 60, height: 96,
          borderRadius: "30px 30px 8px 8px",
          background: "linear-gradient(135deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.08))",
          border: `2.5px solid hsl(var(${accentVar}) / 0.25)`,
          boxShadow: `inset 0 2px 20px rgba(255, 255, 255, 0.3), 0 4px 12px rgba(0, 0, 0, 0.1)`,
        }}
      >
        <div className="absolute left-2.5 top-3 h-8 w-2.5 rounded-full bg-white/40" style={{ transform: "rotate(-8deg)", filter: "blur(1px)" }} />
        <div className="absolute right-3 top-8 h-5 w-1.5 rounded-full bg-white/25" style={{ transform: "rotate(12deg)", filter: "blur(0.5px)" }} />
        <span className="text-2xl opacity-30">✨</span>
      </div>

      {/* Rack — right side with enhanced details */}
      <div className="absolute right-4 top-4" style={{ width: 80 }}>
        <div className="relative mb-1.5 h-1.5 rounded-full shadow-sm" style={{ background: `linear-gradient(90deg, ${accent}, hsl(var(${accentVar}) / 0.7))` }}>
          <div className="absolute -top-2.5 left-1.5 h-4 w-1.5 rounded-sm shadow-sm" style={{ background: accent }} />
          <div className="absolute -top-2.5 right-1.5 h-4 w-1.5 rounded-sm shadow-sm" style={{ background: accent }} />
        </div>
        <div className="mx-auto mb-1.5 h-2.5 w-4 rounded-t-full border-2 border-b-0 shadow-sm" style={{ borderColor: `hsl(var(${accentVar}) / 0.45)` }} />
        <div className="flex justify-center gap-2">
          {[catColor("content"), catColor("pace"), catColor("relationship")].map((bg, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div className="h-2 w-2.5 rounded-t-full border border-b-0 shadow-sm" style={{ borderColor: `hsl(var(${accentVar}) / 0.35)` }} />
              <div className="h-6 w-4 rounded-b-lg shadow-md" style={{ 
                background: bg,
                boxShadow: `0 2px 4px rgba(0,0,0,0.2)`
              }} />
            </div>
          ))}
        </div>
      </div>

      {/* Character — center with enhanced styling */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
        <div className="relative flex flex-col items-center">
          {/* Reaction */}
          <AnimatePresence>
            {reactionEmoji && (
              <FloatingReaction key={reactionEmoji + Date.now()} emoji={reactionEmoji} onDone={onReactionDone} />
            )}
          </AnimatePresence>

          {/* Head with gradient and glow */}
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full text-base font-black text-white shadow-xl"
            style={{ 
              background: `linear-gradient(135deg, ${accent}, hsl(var(${accentVar}) / 0.65))`,
              boxShadow: `0 4px 12px hsl(var(${accentVar}) / 0.4), 0 0 20px hsl(var(${accentVar}) / 0.2)`
            }}
          >
            {prospectInitials}
          </div>

          {/* Outfit pips with glow */}
          <div className="relative -mb-1 mt-1 flex gap-2">
            {[0, 1, 2].map(i => (
              <div
                key={i}
                className="h-2.5 w-2.5 rounded-full border-2 border-white/90 transition-all duration-300"
                style={{
                  background: i < filledCount ? accent : "hsl(var(--muted))",
                  transform: i < filledCount ? "scale(1.2)" : "scale(1)",
                  boxShadow: i < filledCount ? `0 0 8px hsl(var(${accentVar}) / 0.6)` : "none"
                }}
              />
            ))}
          </div>

          {/* Torso with dynamic styling */}
          <motion.div
            key={filledCount}
            initial={{ scale: 0.9, opacity: 0.8 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 20 }}
            className="flex items-center justify-center rounded-t-xl shadow-lg"
            style={{
              width: 72, height: 64,
              background: filledCount > 0 ? torsoColors[Math.min(filledCount, 2)] : "hsl(var(--muted))",
              boxShadow: filledCount > 0 ? `0 4px 12px rgba(0,0,0,0.15)` : "0 2px 6px rgba(0,0,0,0.1)"
            }}
          >
            <span className="text-2xl drop-shadow-sm">{filledCount === 0 ? "👔" : filledCount === 1 ? "🧥" : filledCount === 2 ? "✨" : "🌟"}</span>
          </motion.div>

          {/* Legs with gradient */}
          <div className="flex gap-2">
            <div className="h-9 w-7 rounded-b-lg shadow-md" style={{ background: `linear-gradient(180deg, hsl(var(--hatch-flow-accent) / 0.4), hsl(var(--hatch-flow-accent) / 0.25))` }} />
            <div className="h-9 w-7 rounded-b-lg shadow-md" style={{ background: `linear-gradient(180deg, hsl(var(--hatch-flow-accent) / 0.4), hsl(var(--hatch-flow-accent) / 0.25))` }} />
          </div>
        </div>
      </div>

      {/* Floor shadow with gradient */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-10"
        style={{ background: `linear-gradient(to top, hsl(var(${accentVar}) / 0.2), transparent)` }}
      />
    </div>
  );
}

// ── Tactic card with enhanced styling ───────────────────────────────
function TacticCard({
  item,
  inSlots,
  onPick,
  onUnpick,
}: {
  item: typeof WARDROBE[number];
  inSlots: boolean;
  onPick: () => void;
  onUnpick: () => void;
}) {
  const meta = CAT_META[item.cat];
  const chipFg = meta?.color ?? catColor(item.cat);
  const chipBg = meta?.bg ?? catBg(item.cat);
  const chipGlow = meta?.glow ?? catGlow(item.cat);
  
  return (
    <motion.button
      type="button"
      title={inSlots ? "Double-click to remove from outfit" : undefined}
      onClick={() => { if (!inSlots) onPick(); }}
      onDoubleClick={(e) => {
        e.preventDefault();
        if (inSlots) onUnpick();
      }}
      whileHover={{ y: -2, scale: 1.02 }}
      whileTap={{ scale: 0.96 }}
      className={cn(
        "relative flex flex-col gap-1.5 overflow-hidden rounded-xl border-2 p-3 text-left transition-all duration-200",
        inSlots ? "cursor-pointer bg-card/50" : "cursor-pointer bg-card hover:shadow-md",
      )}
      style={{
        borderColor: inSlots ? chipFg : `${chipFg}40`,
        boxShadow: inSlots 
          ? `0 0 0 3px ${chipGlow}, 0 4px 12px rgba(0,0,0,0.1)` 
          : "0 2px 6px rgba(0,0,0,0.05)",
      }}
    >
      {/* Clothing tag with enhanced styling */}
      <div
        className="absolute -top-px right-3 flex flex-col items-center gap-1 rounded-b-md border border-t-0 bg-card px-1.5 pb-1.5 pt-0.5 shadow-sm"
        style={{ 
          width: 16,
          borderColor: inSlots ? `${chipFg}50` : "hsl(var(--hatch-flow-border) / 0.3)"
        }}
      >
        <div className="h-1.5 w-1.5 rounded-full border shadow-sm" style={{ borderColor: inSlots ? chipFg : "hsl(var(--hatch-flow-border) / 0.35)" }} />
      </div>

      {/* Check badge when selected with glow */}
      {inSlots && (
        <div className="absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-success shadow-md" style={{
          boxShadow: "0 0 8px rgba(34, 197, 94, 0.5)"
        }}>
          <Check className="h-3 w-3 text-white" strokeWidth={3} />
        </div>
      )}

      <span className="text-2xl leading-none drop-shadow-sm">{item.emoji}</span>
      <span className="text-[0.75rem] font-bold leading-tight text-foreground" style={{ fontFamily: f }}>
        {item.label}
      </span>
      <span
        className="inline-block self-start rounded-md px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-wider shadow-sm"
        style={{ 
          background: chipBg, 
          color: chipFg, 
          fontFamily: f,
          border: `1px solid ${chipFg}30`
        }}
      >
        {catLabel(item.cat)}
      </span>
    </motion.button>
  );
}

// ── Outfit slot (hanger) with enhanced visual feedback ───────────────────────────────────────────
function OutfitSlot({
  slotId,
  index,
  phase,
  breakdown,
  onClick,
}: {
  slotId: string | null;
  index: number;
  phase: "pick" | "reveal";
  breakdown?: { id: string; status: "right" | "wrong" | "missed" } | null;
  onClick: () => void;
}) {
  const bd = breakdown ?? null;
  const borderCls = bd?.status === "right"
    ? "border-2 border-success/60 bg-success/8"
    : bd?.status === "wrong"
      ? "border-2 border-destructive/50 bg-destructive/8"
      : slotId
        ? "border-2 border-hatchFlow-accent/40 bg-hatchFlow-accent/[0.06]"
        : "border-0 bg-muted/40 shadow-[inset_0_0_0_1.5px_hsl(var(--hatch-flow-accent)/0.12)]";

  return (
    <motion.button
      type="button"
      disabled={!slotId || phase !== "pick"}
      onClick={onClick}
      whileTap={slotId && phase === "pick" ? { scale: 0.95 } : undefined}
      whileHover={slotId && phase === "pick" ? { y: -1 } : undefined}
      className={cn("relative flex min-h-[88px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 transition-all duration-200", borderCls)}
      style={{
        boxShadow: bd?.status === "right" 
          ? "0 0 0 3px rgba(34, 197, 94, 0.15), 0 2px 8px rgba(0,0,0,0.08)"
          : bd?.status === "wrong"
            ? "0 0 0 3px rgba(239, 68, 68, 0.15), 0 2px 8px rgba(0,0,0,0.08)"
            : slotId 
              ? "0 2px 8px rgba(0,0,0,0.06)"
              : "inset 0 1px 3px rgba(0,0,0,0.05)"
      }}
    >
      {/* Hanger rod with enhanced styling */}
      <div 
        className="absolute -top-px left-1/2 h-3.5 w-10 -translate-x-1/2 rounded-b-lg border border-t-0 bg-gradient-to-b from-muted to-muted/60 shadow-sm" 
        style={{ borderColor: slotId ? "hsl(var(--hatch-flow-border) / 0.35)" : "hsl(var(--hatch-flow-border) / 0.2)" }}
        aria-hidden 
      />

      <span className="text-[0.52rem] font-extrabold uppercase tracking-widest text-muted-foreground/80" style={{ fontFamily: f }}>
        Slot {index + 1}
      </span>

      {slotId ? (
        <>
          <span className="text-2xl drop-shadow-sm">{wEmoji(slotId)}</span>
          <div 
            className="h-2 w-2 rounded-full shadow-sm" 
            style={{ 
              background: catColor(wCat(slotId)),
              boxShadow: `0 0 6px ${catGlow(wCat(slotId))}`
            }} 
          />
          <span className="line-clamp-2 text-center text-[0.7rem] font-bold leading-tight text-foreground" style={{ fontFamily: f }}>
            {wLabel(slotId)}
          </span>
          {bd?.status === "right"  && <Check className="h-4 w-4 text-success drop-shadow-sm"     strokeWidth={2.5} />}
          {bd?.status === "wrong"  && <X     className="h-4 w-4 text-destructive drop-shadow-sm" strokeWidth={2.5} />}
          {phase === "pick" && (
            <span className="text-[0.6rem] text-muted-foreground/50" style={{ fontFamily: f }}>
              tap to remove
            </span>
          )}
        </>
      ) : (
        <span className="text-[0.7rem] italic text-muted-foreground/40" style={{ fontFamily: f }}>Empty</span>
      )}
    </motion.button>
  );
}

// ── Main component ─────────────────────────────────────────────────
export interface ActivityDressingRoomProps {
  screen: DressingRoomScreen;
  onComplete: (passed?: boolean) => void;
}

export function ActivityDressingRoom({ screen, onComplete }: ActivityDressingRoomProps) {
  const rounds = useMemo(
    () => (screen.payload?.rounds?.length ? screen.payload.rounds! : mockDressingRoomPayload.rounds!),
    [screen.payload?.rounds],
  );

  const [rIdx,         setRIdx]         = useState(0);
  const [slots,        setSlots]        = useState<(string | null)[]>([null, null, null]);
  const [phase,        setPhase]        = useState<"pick" | "reveal">("pick");
  const [result,       setResult]       = useState<{
    door: "open" | "ajar" | "slam";
    breakdown: { id: string; status: "right" | "wrong" | "missed" }[];
    quote: string; why: string;
  } | null>(null);
  const [scores,       setScores]       = useState<number[]>([]);
  const [showEnd,      setShowEnd]      = useState(false);
  const [wardFilter,   setWardFilter]   = useState<string>("all");
  const [cluesOpen,    setCluesOpen]    = useState(false);
  const [reactionEmoji,setReactionEmoji]= useState<string | null>(null);
  const notified = useRef(false);

  useEffect(() => {
    if (!showEnd) { notified.current = false; return; }
    if (notified.current) return;
    notified.current = true;
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    onComplete(max > 0 ? total / max >= 0.66 : false);
  }, [showEnd, scores, rounds.length, onComplete]);

  const round  = rounds[rIdx];
  const pv     = P_VARS[round?.personality ?? "driver"];
  const filled  = slots.every(Boolean);
  const picked  = slots.filter(Boolean).length;
  const accent  = `hsl(var(${pv.accentVar}))`;
  const accentBorder = `hsl(var(${pv.accentVar}) / 0.4)`;

  const filteredWardrobe = useMemo(
    () => wardFilter === "all" ? WARDROBE : WARDROBE.filter(w => w.cat === wardFilter),
    [wardFilter],
  );

  const CORRECT_EMOJIS = ["🔥", "✨", "💯", "👏", "🎯"];
  const WRONG_EMOJIS   = ["😬", "🤔", "❌", "😅"];

  function addItem(id: string) {
    if (phase !== "pick" || slots.includes(id)) return;
    const e = slots.findIndex(s => s === null);
    if (e < 0) return;
    setSlots(p => { const n = [...p]; n[e] = id; return n; });
    const isLikelyCorrect = round?.correctItemIds?.includes(id);
    const pool = isLikelyCorrect ? CORRECT_EMOJIS : WRONG_EMOJIS;
    setReactionEmoji(pool[Math.floor(Math.random() * pool.length)]);
  }

  function removeSlot(i: number) {
    if (phase !== "pick") return;
    setSlots(p => { const n = [...p]; n[i] = null; return n; });
  }

  function removeItemById(id: string) {
    if (phase !== "pick") return;
    setSlots(p => {
      const i = p.indexOf(id);
      if (i < 0) return p;
      const n = [...p];
      n[i] = null;
      return n;
    });
  }

  function submit() {
    if (!filled || !round) return;
    const p2   = slots.filter(Boolean) as string[];
    const door = score(p2, round.correctItemIds);
    const cs   = new Set(round.correctItemIds);
    const ps2  = new Set(p2);
    const breakdown: { id: string; status: "right" | "wrong" | "missed" }[] = [
      ...p2.map(id => ({ id, status: cs.has(id) ? ("right" as const) : ("wrong" as const) })),
      ...round.correctItemIds.filter(id => !ps2.has(id)).map(id => ({ id, status: "missed" as const })),
    ];
    const { quote, why } = reaction(round.personality, door);
    setResult({ door, breakdown, quote, why });
    setScores(s => [...s, door === "open" ? 3 : door === "ajar" ? 2 : 0]);
    setReactionEmoji(door === "open" ? "🔥" : door === "ajar" ? "✨" : "😬");
    setPhase("reveal");
  }

  function nextRound() {
    if (rIdx >= rounds.length - 1) { setShowEnd(true); return; }
    setRIdx(i => i + 1);
    setSlots([null, null, null]);
    setPhase("pick");
    setResult(null);
    setWardFilter("all");
    setCluesOpen(false);
    setReactionEmoji(null);
  }

  // ── End screen with enhanced visuals ────────────────────────────────────────────────────
  if (showEnd) {
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    const pct   = Math.round((total / max) * 100);
    const ring  = pct >= 75 ? "#22c55e" : pct >= 50 ? "#f59e0b" : "#ef4444";
    const ringGlow = pct >= 75 ? "rgba(34, 197, 94, 0.3)" : pct >= 50 ? "rgba(245, 158, 11, 0.3)" : "rgba(239, 68, 68, 0.3)";
    const label = pct === 100 ? "Perfect read" : pct >= 75 ? "Sharp instincts" : pct >= 50 ? "Solid — keep refining" : "Replay and retry";
    
    return (
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-md px-4 pb-8 pt-4">
        <div className="rounded-[1.5rem] border shadow-2xl" style={{
          borderColor: "hsl(var(--hatch-flow-border) / 0.3)",
          background: "linear-gradient(to bottom, hsl(var(--card)), hsl(var(--muted) / 0.3))"
        }}>
          <div className="p-8">
            <div className="mb-6 text-center">
              <div className="relative mx-auto mb-4 h-32 w-32">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 96 96">
                  <circle cx="48" cy="48" r="42" fill="none" className="stroke-muted/30" strokeWidth="7" />
                  <motion.circle cx="48" cy="48" r="42" fill="none" stroke={ring} strokeWidth="7" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 42}`}
                    initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                    animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - pct / 100) }}
                    transition={{ duration: 1.4, ease: "easeOut", delay: 0.15 }}
                    style={{ filter: `drop-shadow(0 0 8px ${ringGlow})` }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-black text-foreground" style={{ fontFamily: f }}>{pct}%</span>
                </div>
              </div>
              <h2 className="text-xl font-extrabold text-foreground" style={{ fontFamily: f }}>{label}</h2>
              <p className="mt-1.5 text-sm font-semibold text-muted-foreground" style={{ fontFamily: f }}>{total} / {max} style points</p>
            </div>
            <div className="space-y-2.5">
              {rounds.map((rr, i) => {
                const rp  = P_VARS[rr.personality];
                const pts = scores[i] ?? 0;
                const door = pts === 3 ? "open" : pts === 2 ? "ajar" : "slam";
                const dc   = door === "open" ? "text-success" : door === "ajar" ? "text-warning" : "text-destructive";
                return (
                  <motion.div key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                    className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-sm"
                    style={{ borderColor: "hsl(var(--hatch-flow-border) / 0.25)" }}>
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 text-base font-black shadow-sm"
                      style={{ 
                        background: `linear-gradient(135deg, hsl(var(${rp.accentVar}) / 0.18), hsl(var(${rp.accentVar}) / 0.08))`, 
                        borderColor: `hsl(var(${rp.accentVar}) / 0.4)`, 
                        color: `hsl(var(${rp.accentTextVar}))`, 
                        fontFamily: f 
                      }}>
                      {rr.prospectName.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-foreground" style={{ fontFamily: f }}>{rr.prospectName}</p>
                      <p className="text-xs font-medium text-muted-foreground" style={{ fontFamily: f }}>{rp.label}</p>
                    </div>
                    <div className={cn("text-right", dc)} style={{ fontFamily: f }}>
                      <div className="text-base font-black">{pts}/3</div>
                      <div className="text-[0.58rem] font-bold uppercase tracking-wider">{door === "open" ? "In" : door === "ajar" ? "Partial" : "Closed"}</div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
            <p className="mt-6 text-center text-xs text-muted-foreground" style={{ fontFamily: f }}>
              Tap <strong className="text-foreground">Continue</strong> below to move on.
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

  if (!round) return null;

  return (
    <motion.div key={rIdx} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-2">

      {/* Top bar with enhanced styling */}
      <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
        <div>
          <p className="text-[0.62rem] font-extrabold uppercase tracking-[0.2em] text-muted-foreground/80" style={{ fontFamily: f }}>Dressing Room</p>
          <p className="text-sm font-bold text-foreground" style={{ fontFamily: f }}>Buyer {rIdx + 1} of {rounds.length}</p>
        </div>
        <div className="flex gap-1.5">
          {rounds.map((_, i) => (
            <motion.div 
              key={i} 
              className={cn("h-2.5 rounded-full transition-all shadow-sm", 
                i < rIdx ? "w-7 bg-success" : i === rIdx ? "w-7 bg-[color:var(--blue)]" : "w-2.5 bg-muted-foreground/20"
              )}
              style={{
                boxShadow: i === rIdx ? "0 0 8px color-mix(in oklab, var(--blue) 55%, transparent)" : undefined
              }}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.05fr_1fr]">
        <section className="space-y-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 sm:p-4">
          {/* Scene */}
          <DressingRoomScene
            prospectInitials={round.prospectName.slice(0, 2).toUpperCase()}
            accentVar={pv.accentVar}
            headerBgVar={pv.headerBgVar}
            filledCount={picked}
            reactionEmoji={reactionEmoji}
            onReactionDone={() => setReactionEmoji(null)}
          />

          {/* Buyer identity strip */}
          <div className="mb-1 flex items-center gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 shadow-sm">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border-2 text-lg font-black shadow-sm"
              style={{ 
                background: `linear-gradient(135deg, hsl(var(${pv.accentVar}) / 0.2), hsl(var(${pv.accentVar}) / 0.08))`, 
                borderColor: accentBorder, 
                color: accent, 
                fontFamily: f 
              }}>
              {round.prospectName.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <span className="inline-block rounded-full px-2.5 py-1 text-[0.58rem] font-extrabold uppercase tracking-widest shadow-sm"
                style={{ background: `hsl(var(${pv.accentVar}) / 0.2)`, color: accent, fontFamily: f }}>
                {pv.emoji} {pv.label}
              </span>
              <p className="mt-1 font-extrabold text-foreground" style={{ fontFamily: f }}>{round.prospectName}</p>
              <p className="text-xs font-medium text-muted-foreground" style={{ fontFamily: f }}>{round.role}</p>
            </div>
            <button
              type="button"
              onClick={() => setCluesOpen(v => !v)}
              className="rounded-xl border px-3.5 py-2 text-[0.68rem] font-bold shadow-sm transition-all"
              style={{
                fontFamily: f,
                borderColor: cluesOpen ? "var(--bb)" : "var(--line2)",
                background: cluesOpen ? "color-mix(in oklab, var(--blue) 12%, var(--s2))" : "var(--s2)",
                color: cluesOpen ? "var(--blue)" : "hsl(var(--muted-foreground))",
              }}
            >
              {cluesOpen ? "Hide" : "🔍 Clues"}
            </button>
          </div>

          <AnimatePresence>
            {cluesOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden"
              >
                <div className="rounded-2xl border border-[color:var(--line2)] px-4 py-3.5 shadow-sm" style={{ 
                  background: "color-mix(in oklab, var(--blue) 6%, var(--s2))" 
                }}>
                  <p className="mb-2.5 text-[0.6rem] font-extrabold uppercase tracking-[0.16em] text-muted-foreground" style={{ fontFamily: f }}>Clues from their world</p>
                  <div className="space-y-2.5">
                    {round.cues.map((c, i) => (
                      <div key={i} className="flex items-start gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[0.65rem] font-black text-white shadow-sm"
                          style={{ background: "var(--blue)", fontFamily: f }}>{i + 1}</span>
                        <span className="text-[0.8rem] leading-snug text-foreground" style={{ fontFamily: f }}>{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 sm:p-4">
          {/* Outfit slots */}
          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[0.62rem] font-extrabold uppercase tracking-[0.16em] text-muted-foreground/80" style={{ fontFamily: f }}>Your outfit</p>
              <span className="text-xs font-bold text-muted-foreground" style={{ fontFamily: f }}>
                <span style={{ color: picked === 3 ? "var(--blue)" : undefined, fontWeight: picked === 3 ? 900 : undefined }}>{picked}</span>/3
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {slots.map((slotId, i) => (
                <OutfitSlot
                  key={i}
                  slotId={slotId}
                  index={i}
                  phase={phase}
                  breakdown={phase === "reveal" && result ? result.breakdown.find(b => b.id === slotId) ?? null : null}
                  onClick={() => slotId && removeSlot(i)}
                />
              ))}
            </div>
          </div>

          {/* Pick phase: filters + tactic grid */}
          {phase === "pick" && (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                {WARDROBE_FILTERS.map(fl => (
                  <button key={fl.id} type="button" onClick={() => setWardFilter(fl.id)}
                    className={cn("rounded-full px-3.5 py-2 text-[0.68rem] font-bold uppercase tracking-wide transition-all shadow-sm",
                      wardFilter === fl.id
                        ? "bg-[color:var(--blue)] text-white shadow-hatch-flow-sm"
                        : "border border-[color:var(--line2)] bg-[color:var(--s2)] text-muted-foreground hover:bg-[color:var(--s1)] hover:border-[color:var(--bb)]")}
                    style={{ fontFamily: f }}>
                    {fl.label}
                  </button>
                ))}
              </div>

              <div className="mb-4 grid grid-cols-2 gap-2 xl:grid-cols-3">
                {filteredWardrobe.map(w => (
                  <TacticCard
                    key={w.id}
                    item={w}
                    inSlots={slots.includes(w.id)}
                    onPick={() => addItem(w.id)}
                    onUnpick={() => removeItemById(w.id)}
                  />
                ))}
              </div>

              <motion.button type="button" disabled={!filled}
                whileHover={filled ? { scale: 1.01, y: -1 } : undefined}
                whileTap={filled ? { scale: 0.98 } : undefined}
                onClick={submit}
                className={cn("w-full rounded-2xl py-4 text-sm font-extrabold uppercase tracking-[0.14em] shadow-lg transition-all",
                  filled ? "text-white shadow-hatch-flow-sm" : "cursor-not-allowed bg-muted/60 text-muted-foreground/60 shadow-none")}
                style={filled ? { 
                  fontFamily: f, 
                  background: "linear-gradient(135deg, var(--blue) 0%, color-mix(in oklab, var(--blue) 78%, black) 100%)",
                  boxShadow: "0 4px 16px color-mix(in oklab, var(--blue) 28%, transparent), 0 2px 8px rgba(0,0,0,0.1)"
                } : { fontFamily: f }}>
                {filled ? "Walk in →" : `${3 - picked} more move${3 - picked === 1 ? "" : "s"}`}
              </motion.button>
            </>
          )}
        </section>
      </div>

      {/* Reveal phase with enhanced visuals */}
      <AnimatePresence>
        {phase === "reveal" && result && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 220, damping: 24 }} className="mt-4 space-y-4">

            {/* Door result */}
            <div className={cn("overflow-hidden rounded-[1.25rem] border-2 bg-card shadow-xl",
              result.door === "open" && "border-success/50",
              result.door === "ajar" && "border-warning/50",
              result.door === "slam" && "border-destructive/50")}
              style={{
                boxShadow: result.door === "open" 
                  ? "0 0 0 4px rgba(34, 197, 94, 0.1), 0 8px 24px rgba(0,0,0,0.12)"
                  : result.door === "ajar"
                    ? "0 0 0 4px rgba(245, 158, 11, 0.1), 0 8px 24px rgba(0,0,0,0.12)"
                    : "0 0 0 4px rgba(239, 68, 68, 0.1), 0 8px 24px rgba(0,0,0,0.12)"
              }}>
              <div className={cn("flex items-center gap-4 px-4 py-4",
                result.door === "open" && "bg-success/12",
                result.door === "ajar" && "bg-warning/12",
                result.door === "slam" && "bg-destructive/12")}>
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border bg-card text-4xl shadow-md" style={{
                  borderColor: "hsl(var(--hatch-flow-border) / 0.3)"
                }}>
                  {result.door === "open" ? "🚪" : result.door === "ajar" ? "🚪" : "🔒"}
                </div>
                <div>
                  <h3 className="text-lg font-black text-foreground" style={{ fontFamily: f }}>
                    {result.door === "open" ? "They open up" : result.door === "ajar" ? "Mixed signal" : "Door stays shut"}
                  </h3>
                  <p className="text-xs font-medium text-muted-foreground" style={{ fontFamily: f }}>
                    {pv.label} · {result.door === "open" ? "3/3" : result.door === "ajar" ? "2/3" : "0–1/3"} match
                  </p>
                </div>
              </div>
              <div className="space-y-3 px-4 py-4">
                <div className="rounded-xl border bg-muted/30 px-4 py-3.5 shadow-sm" style={{
                  borderColor: "hsl(var(--hatch-flow-border) / 0.25)"
                }}>
                  <p className="text-[0.68rem] font-extrabold uppercase tracking-wider text-muted-foreground/80" style={{ fontFamily: f }}>Their line</p>
                  <p className="mt-1.5 text-[0.9rem] font-medium italic leading-relaxed text-foreground" style={{ fontFamily: f }}>{result.quote}</p>
                </div>
                <p className="text-sm font-medium leading-relaxed text-muted-foreground" style={{ fontFamily: f }}>{result.why}</p>
              </div>
            </div>

            {/* Scorecard */}
            <div>
              <p className="mb-2.5 text-[0.62rem] font-extrabold uppercase tracking-[0.16em] text-muted-foreground/80" style={{ fontFamily: f }}>Scorecard</p>
              <div className="space-y-2">
                {result.breakdown.map((b, bi) => {
                  const c  = b.status === "right" ? "border-success/40 bg-success/8" : b.status === "wrong" ? "border-destructive/35 bg-destructive/8" : "border-warning/35 bg-warning/8";
                  const tc = b.status === "right" ? "text-success"     : b.status === "wrong" ? "text-destructive"  : "text-warning";
                  return (
                    <motion.div key={`${b.id}-${bi}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: bi * 0.05 }}
                      className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-3 shadow-sm", c)}>
                      {b.status === "right"  ? <Check  className={cn("h-4 w-4 shrink-0", tc)} strokeWidth={2.5} />
                      : b.status === "wrong" ? <X      className={cn("h-4 w-4 shrink-0", tc)} strokeWidth={2.5} />
                      :                        <Minus  className={cn("h-4 w-4 shrink-0", tc)} strokeWidth={2.5} />}
                      <span className="text-2xl drop-shadow-sm">{wEmoji(b.id)}</span>
                      <div className="h-2.5 w-2.5 shrink-0 rounded-full shadow-sm" style={{ 
                        background: catColor(wCat(b.id)),
                        boxShadow: `0 0 6px ${catGlow(wCat(b.id))}`
                      }} />
                      <span className="flex-1 text-sm font-semibold text-foreground" style={{ fontFamily: f }}>{wLabel(b.id)}</span>
                      <span className={cn("text-[0.58rem] font-extrabold uppercase tracking-wider", tc)} style={{ fontFamily: f }}>
                        {b.status === "missed" ? "needed" : b.status}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {result.door !== "open" && (
              <button type="button"
                onClick={() => { setPhase("pick"); setResult(null); setSlots([null, null, null]); setScores(s => s.length ? s.slice(0, -1) : s); }}
                className="w-full rounded-2xl border-2 bg-hatchFlow-accent/8 py-4 text-sm font-bold text-foreground shadow-sm transition-all hover:bg-hatchFlow-accent/12 hover:shadow-md"
                style={{ fontFamily: f, borderColor: "hsl(var(--hatch-flow-accent) / 0.4)" }}>
                Try again
              </button>
            )}
            <button type="button" onClick={nextRound}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border bg-muted/60 py-4 text-sm font-bold text-foreground shadow-sm transition-all hover:bg-muted/80 hover:shadow-md"
              style={{ fontFamily: f, borderColor: "hsl(var(--hatch-flow-border) / 0.3)" }}>
              {rIdx >= rounds.length - 1 ? <><Sparkles className="h-4 w-4 text-accent drop-shadow-sm" /> See final results</> : <>Next buyer →</>}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}