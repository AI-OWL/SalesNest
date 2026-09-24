"use client";

import { useMemo, useState, useEffect, useRef, useCallback, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GripVertical, SlidersHorizontal } from "lucide-react";
import type { ConversationMixRound, ConversationMixScreen, WardrobePersonality } from "../screenFlowTypes";

const f = "var(--font-app)";
const DRAG_TYPE = "application/x-conversation-mix";

const THEME = {
  color: "var(--blue)",
  border: "var(--bb)",
  bg: "var(--bt)",
  shadow: "0 4px 20px color-mix(in oklab, var(--blue) 28%, transparent)",
  hoverGlow: "0 0 16px color-mix(in oklab, var(--blue) 24%, transparent)",
} as const;

const CORRECT_THEME = {
  color: "var(--g)",
  border: "var(--gb)",
  bg: "var(--gt)",
} as const;

const WRONG_THEME = {
  color: "var(--r)",
  border: "color-mix(in oklab, var(--r) 36%, var(--line2))",
  bg: "var(--rt)",
} as const;

const PANEL: CSSProperties = {
  borderRadius: 16,
  background: "var(--s1)",
  boxShadow: "0 12px 36px hsl(var(--foreground)/0.05)",
  padding: "18px 20px",
};

const CAT_LABEL: Record<string, string> = {
  content: "Content",
  pace: "Pace",
  relationship: "Trust",
  structure: "Structure",
};

const WARDROBE: Record<
  string,
  { label: string; desc: string; cat: "content" | "pace" | "relationship" | "structure" }
> = {
  lead_data: { label: "Lead with data", desc: "Open with stats and proof points", cat: "content" },
  open_story: { label: "Open with a story", desc: "Hook them emotionally before the pitch", cat: "content" },
  ask_pitch: { label: "Ask before pitching", desc: "Let them talk first, then match", cat: "structure" },
  match_pace: { label: "Match their pace", desc: "Mirror their energy and speed", cat: "pace" },
  give_control: { label: "Give them control", desc: "Let them set the agenda", cat: "pace" },
  rapport: { label: "Build rapport first", desc: "Warm up before business", cat: "relationship" },
  vision: { label: "Paint the vision", desc: "Show what success looks like", cat: "content" },
  challenge: { label: "Challenge gently", desc: "Push them to think differently", cat: "structure" },
  validate: { label: "Validate feelings", desc: "Acknowledge before moving forward", cat: "relationship" },
  team: { label: "Include their team", desc: "Bring others into the conversation", cat: "relationship" },
  proof: { label: "Bring social proof", desc: "Share relevant wins and case studies", cat: "content" },
  time: { label: "Give them time", desc: "Don't rush — let decisions breathe", cat: "pace" },
};

const ALL_MOVE_IDS = Object.keys(WARDROBE);

const PERSONALITY: Record<WardrobePersonality, { label: string; tagline: string }> = {
  driver: { label: "Driver", tagline: "Results focused. No fluff." },
  expressive: { label: "Expressive", tagline: "Energetic. Needs the big picture." },
  analytical: { label: "Analytical", tagline: "Data driven. Process first." },
  amiable: { label: "Amiable", tagline: "Relationship led. Consensus needed." },
};

type ViewPhase = "brief" | "live";
type RoundPhase = "mix" | "reveal";
type MixResult = "sync" | "drift" | "static";

type DragPayload = { id: string; from: "pool" | "slot"; slotIndex?: number };

function wLabel(id: string) {
  return WARDROBE[id]?.label ?? id;
}
function wDesc(id: string) {
  return WARDROBE[id]?.desc ?? "";
}
function wCat(id: string) {
  return WARDROBE[id]?.cat ?? "content";
}

function buildRoundOptions(round: ConversationMixRound): string[] {
  if (round.optionIds?.length === 6) return [...round.optionIds];
  const correct = [...round.correctItemIds];
  const correctSet = new Set(correct);
  const seed = round.prospectName.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const distractors = ALL_MOVE_IDS.filter((id) => !correctSet.has(id))
    .sort((a, b) => ((a.charCodeAt(0) + seed) % 17) - ((b.charCodeAt(0) + seed) % 17))
    .slice(0, 3);
  return [...correct, ...distractors];
}

function scoreMix(picked: string[], correct: [string, string, string]): MixResult {
  const m = picked.filter((p) => correct.includes(p)).length;
  return m === 3 ? "sync" : m >= 2 ? "drift" : "static";
}

function reaction(p: WardrobePersonality, result: MixResult): { quote: string; why: string } {
  const M: Record<WardrobePersonality, Record<MixResult, { quote: string; why: string }>> = {
    driver: {
      sync: { quote: "Okay — you're speaking my language. Let's go.", why: "All three moves signalled speed, outcomes, and respect for their time. Drivers open up when they feel you're on their level." },
      drift: { quote: "I'll hear you out. Get to the point fast.", why: "Two right moves bought patience, but the miss softened an approach that should have stayed sharp." },
      static: { quote: "This isn't the right energy. We're done.", why: "Rapport building and vision read as delays. Every touch needs to signal direct value." },
    },
    expressive: {
      sync: { quote: "YES. This is exactly the energy I needed.", why: "Vision, story, and validation hit every part of how Expressives process trust. They felt understood and inspired." },
      drift: { quote: "I love this direction — but what's the bigger story?", why: "Expressives need the full emotional arc before they fully commit." },
      static: { quote: "Whoa — I was getting excited and you went cold.", why: "Data and process before vision kills an Expressive's momentum." },
    },
    analytical: {
      sync: { quote: "Good. I appreciate you're not rushing me.", why: "Data, time, and asking first sent one message: you're here on their terms. That's the only way an Analytical opens." },
      drift: { quote: "Alright. But I'll need everything documented.", why: "Two right moves, but the miss introduced friction in their verification process." },
      static: { quote: "I still have twelve questions.", why: "Story and rapport without data feel like deflection to an Analytical." },
    },
    amiable: {
      sync: { quote: "That's so refreshing. Most people just push me.", why: "Rapport, validation, and team inclusion told this Amiable: you're safe and no one will be steamrolled." },
      drift: { quote: "That's nice — can we loop in my colleague?", why: "Warm but didn't go deep enough on team inclusion and validation." },
      static: { quote: "I'm not sure I'm ready for this yet.", why: "Speed without warmth reads as pressure. Amiables close quietly — the worst outcome." },
    },
  };
  return M[p][result];
}

function parseDragData(e: React.DragEvent): DragPayload | null {
  try {
    const raw = e.dataTransfer.getData(DRAG_TYPE) || e.dataTransfer.getData("text/plain");
    return JSON.parse(raw) as DragPayload;
  } catch {
    return null;
  }
}

function SessionProgress({ current, total }: { current: number; total: number }) {
  const pct = total > 0 ? (current / total) * 100 : 0;
  return (
    <div style={{ padding: "10px 16px", borderRadius: 12, background: "var(--s2)", border: "1px solid var(--line2)", marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <span style={{ fontFamily: f, fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "hsl(var(--muted-foreground))" }}>
          Session progress
        </span>
        <span style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 700, color: THEME.color }}>
          {current} / {total}
        </span>
      </div>
      <div style={{ height: 5, borderRadius: 99, background: "var(--line2)", overflow: "hidden" }}>
        <motion.div animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 140, damping: 20 }} style={{ height: "100%", borderRadius: 99, background: THEME.color }} />
      </div>
    </div>
  );
}

function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 8 }}>
      <span style={{ fontFamily: f, fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "hsl(var(--muted-foreground))" }}>
        {children}
      </span>
      {right}
    </div>
  );
}

function MoveChip({
  id,
  draggable,
  onTap,
  dimmed,
  onDragBegin,
  onDragFinish,
  fill,
}: {
  id: string;
  draggable: boolean;
  onTap?: () => void;
  dimmed?: boolean;
  onDragBegin?: () => void;
  onDragFinish?: () => void;
  fill?: boolean;
}) {
  const item = WARDROBE[id];
  const [hover, setHover] = useState(false);
  if (!item) return null;

  return (
    <div
      role="button"
      tabIndex={draggable ? 0 : -1}
      draggable={draggable}
      onClick={onTap}
      onKeyDown={(e) => {
        if (onTap && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onTap();
        }
      }}
      onDragStart={(e) => {
        if (!draggable) return;
        const payload: DragPayload = { id, from: "pool" };
        e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
        e.dataTransfer.setData("text/plain", JSON.stringify(payload));
        e.dataTransfer.effectAllowed = "move";
        onDragBegin?.();
      }}
      onDragEnd={() => onDragFinish?.()}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "12px 14px",
        borderRadius: 12,
        border: hover && draggable ? `1px solid ${THEME.border}` : "1px solid var(--line2)",
        background: hover && draggable ? THEME.bg : "var(--s2)",
        boxShadow: hover && draggable ? THEME.hoverGlow : "none",
        cursor: draggable ? "grab" : "default",
        userSelect: "none",
        touchAction: "none",
        opacity: dimmed ? 0.4 : 1,
        transition: "border-color 0.15s, background 0.15s, box-shadow 0.15s, opacity 0.15s",
        height: fill ? "100%" : undefined,
        minHeight: fill ? 0 : undefined,
        width: fill ? "100%" : undefined,
      }}
    >
      {draggable && (
        <GripVertical size={15} style={{ color: hover ? THEME.color : "hsl(var(--muted-foreground))", flexShrink: 0 }} />
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ margin: "0 0 3px", fontFamily: f, fontSize: "0.58rem", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: THEME.color }}>
          {CAT_LABEL[item.cat]}
        </p>
        <p style={{ margin: 0, fontFamily: f, fontSize: "0.86rem", fontWeight: 600, lineHeight: 1.35, color: "hsl(var(--foreground))" }}>
          {item.label}
        </p>
      </div>
    </div>
  );
}

const WORKSPACE_H = 400;

export interface ActivityConversationMixProps {
  screen: ConversationMixScreen;
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  variant?: "learner" | "admin";
}

export function ActivityConversationMix({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  variant = "learner",
}: ActivityConversationMixProps) {
  const rounds = useMemo(
    () => screen.payload?.rounds ?? [],
    [screen.payload?.rounds],
  );

  const [viewPhase, setViewPhase] = useState<ViewPhase>(variant === "admin" ? "live" : "brief");
  const [rIdx, setRIdx] = useState(0);
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null]);
  const [roundPhase, setRoundPhase] = useState<RoundPhase>("mix");
  const [result, setResult] = useState<{
    mix: MixResult;
    breakdown: { id: string; status: "right" | "wrong" | "missed" }[];
    quote: string;
    why: string;
  } | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [showEnd, setShowEnd] = useState(false);
  const [hoverSlot, setHoverSlot] = useState<number | "pool" | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const notified = useRef(false);

  const round = rounds[rIdx];
  const roundOptions = useMemo(() => (round ? buildRoundOptions(round) : []), [round]);
  const pool = roundOptions.filter((id) => !slots.includes(id));
  const pv = PERSONALITY[round?.personality ?? "driver"];
  const filled = slots.every(Boolean);
  const picked = slots.filter(Boolean).length;

  const howItWorks = [
    { title: "Read the buyer's signals", detail: "Each session gives you clues about how they think and decide." },
    { title: "Drag three moves into place", detail: "Pick from six options and drop them into your approach." },
    { title: "Review their reaction", detail: "See whether your approach lands — and why it worked or missed." },
  ];

  const resetRoundMix = useCallback(() => {
    setSlots([null, null, null]);
    setRoundPhase("mix");
    setResult(null);
    setHoverSlot(null);
    setDraggingId(null);
  }, []);

  useEffect(() => {
    if (!showEnd) {
      notified.current = false;
      return;
    }
    if (notified.current) return;
    notified.current = true;
    const total = scores.reduce((a, b) => a + b, 0);
    const max = rounds.length * 3;
    onComplete(max > 0 ? total / max >= 0.66 : false);
  }, [showEnd, scores, rounds.length, onComplete]);

  function startSession() {
    setViewPhase("live");
    setRIdx(0);
    resetRoundMix();
    setScores([]);
    setShowEnd(false);
  }

  function placeInSlot(itemId: string, slotIndex: number, fromSlotIndex?: number) {
    setSlots((prev) => {
      const next = [...prev];
      const displaced = next[slotIndex];

      if (fromSlotIndex !== undefined) {
        if (fromSlotIndex === slotIndex) return prev;
        next[fromSlotIndex] = displaced;
        next[slotIndex] = itemId;
        return next;
      }

      const existingSlot = next.findIndex((s) => s === itemId);
      if (existingSlot >= 0) next[existingSlot] = null;
      next[slotIndex] = itemId;
      return next;
    });
  }

  function returnToPool(itemId: string) {
    setSlots((prev) => prev.map((s) => (s === itemId ? null : s)));
  }

  function tapPoolItem(id: string) {
    if (roundPhase !== "mix") return;
    const empty = slots.findIndex((s) => s === null);
    if (empty < 0) return;
    placeInSlot(id, empty);
  }

  function tapSlot(index: number) {
    if (roundPhase !== "mix") return;
    const id = slots[index];
    if (id) returnToPool(id);
  }

  function handlePoolDragStart(id: string) {
    setDraggingId(id);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setHoverSlot(null);
  }

  function handleSlotDrop(e: React.DragEvent, slotIndex: number) {
    e.preventDefault();
    setHoverSlot(null);
    setDraggingId(null);
    const data = parseDragData(e);
    if (!data || roundPhase !== "mix") return;
    if (data.from === "slot" && data.slotIndex !== undefined) {
      placeInSlot(data.id, slotIndex, data.slotIndex);
    } else {
      placeInSlot(data.id, slotIndex);
    }
  }

  function handlePoolDrop(e: React.DragEvent) {
    e.preventDefault();
    setHoverSlot(null);
    setDraggingId(null);
    const data = parseDragData(e);
    if (!data || roundPhase !== "mix" || data.from !== "slot") return;
    returnToPool(data.id);
  }

  function submitMix() {
    if (!filled || !round) return;
    const p2 = slots.filter(Boolean) as string[];
    const mix = scoreMix(p2, round.correctItemIds);
    const cs = new Set(round.correctItemIds);
    const ps2 = new Set(p2);
    const breakdown: { id: string; status: "right" | "wrong" | "missed" }[] = [
      ...p2.map((id) => ({ id, status: cs.has(id) ? ("right" as const) : ("wrong" as const) })),
      ...round.correctItemIds.filter((id) => !ps2.has(id)).map((id) => ({ id, status: "missed" as const })),
    ];
    const { quote, why } = reaction(round.personality, mix);
    setResult({ mix, breakdown, quote, why });
    setScores((s) => [...s, mix === "sync" ? 3 : mix === "drift" ? 2 : 0]);
    setRoundPhase("reveal");
    if (mix === "sync") onCorrect?.();
    else onWrong?.();
  }

  function nextRound() {
    if (rIdx >= rounds.length - 1) {
      setShowEnd(true);
      return;
    }
    setRIdx((i) => i + 1);
    resetRoundMix();
  }

  function retryRound() {
    resetRoundMix();
    setScores((s) => s.slice(0, -1));
  }

  if (rounds.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: f, color: "hsl(var(--muted-foreground))" }}>No sessions configured.</p>
      </div>
    );
  }

  if (viewPhase === "brief") {
    return (
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} style={{ flex: 1, padding: "28px 20px 100px", maxWidth: 520, margin: "0 auto", width: "100%" }}>
        <div style={{ padding: "24px 22px", borderRadius: 16, background: "var(--s1)", marginBottom: 16, boxShadow: "0 16px 40px hsl(var(--foreground)/0.06)" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 18 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: THEME.bg, border: `1px solid ${THEME.border}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <SlidersHorizontal size={20} style={{ color: THEME.color }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: "0 0 6px", fontFamily: f, fontSize: "0.58rem", fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: THEME.color }}>
                Personality adaptation
              </p>
              <h2 style={{ margin: 0, fontFamily: f, fontWeight: 800, fontSize: "1.35rem", lineHeight: 1.25, color: "hsl(var(--foreground))" }}>
                Conversation Mix
              </h2>
            </div>
          </div>

          <div style={{ padding: "14px 16px", borderRadius: 12, background: "var(--s2)", border: "1px solid var(--line2)", marginBottom: 20 }}>
            <p style={{ margin: "0 0 8px", fontFamily: f, fontSize: "0.94rem", fontWeight: 600, color: "hsl(var(--foreground))", lineHeight: 1.55 }}>
              Every buyer has a rhythm. Drag the three moves that match how they decide.
            </p>
            <p style={{ margin: 0, fontFamily: f, fontSize: "0.86rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.6 }}>
              Six options per buyer — pick and drop the best three into your approach.
            </p>
          </div>

          <div style={{ fontFamily: f, fontSize: "0.65rem", letterSpacing: "0.1em", textTransform: "uppercase", color: "hsl(var(--muted-foreground))", marginBottom: 10, fontWeight: 700 }}>
            Your task
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {howItWorks.map((step, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", borderRadius: 10, background: "var(--s1)", border: "1px solid var(--line2)" }}>
                <span style={{ width: 22, height: 22, borderRadius: "50%", background: THEME.bg, border: `1px solid ${THEME.border}`, color: THEME.color, fontFamily: f, fontSize: "0.68rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>
                  {i + 1}
                </span>
                <div>
                  <div style={{ fontFamily: f, fontSize: "0.88rem", fontWeight: 700, color: "hsl(var(--foreground))", lineHeight: 1.4, marginBottom: 2 }}>{step.title}</div>
                  <div style={{ fontFamily: f, fontSize: "0.82rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.5 }}>{step.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <motion.button type="button" whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} onClick={startSession} style={{ width: "100%", padding: "16px", borderRadius: 12, border: "none", cursor: "pointer", fontFamily: f, fontWeight: 700, fontSize: "0.9rem", background: THEME.color, color: "white", boxShadow: THEME.shadow }}>
          Begin session
        </motion.button>
      </motion.div>
    );
  }

  if (showEnd) {
    const total = scores.reduce((a, b) => a + b, 0);
    const max = rounds.length * 3;
    const pct = Math.round((total / max) * 100);
    const label = pct === 100 ? "Perfect read" : pct >= 75 ? "Strong adaptation" : pct >= 50 ? "Solid — keep refining" : "Review and retry";

    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} style={{ flex: 1, padding: "24px 16px 100px", maxWidth: 520, margin: "0 auto", width: "100%" }}>
        <div style={{ textAlign: "center", marginBottom: 22, padding: "20px 16px", borderRadius: 14, background: THEME.bg }}>
          <p style={{ margin: "0 0 4px", fontFamily: f, fontSize: "0.62rem", fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: THEME.color }}>Results</p>
          <h2 style={{ margin: "0 0 6px", fontFamily: f, fontWeight: 800, fontSize: "1.2rem", color: "hsl(var(--foreground))" }}>{label}</h2>
          <p style={{ margin: 0, fontFamily: f, fontSize: "0.86rem", color: "hsl(var(--muted-foreground))" }}>{total} / {max} points · {pct}%</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rounds.map((rr, i) => {
            const rp = PERSONALITY[rr.personality];
            const pts = scores[i] ?? 0;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px 14px", borderRadius: 12, background: "var(--s2)", border: "1px solid var(--line2)" }}>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontFamily: f, fontSize: "0.88rem", fontWeight: 700, color: "hsl(var(--foreground))" }}>{rr.prospectName}</p>
                  <p style={{ margin: 0, fontFamily: f, fontSize: "0.75rem", color: "hsl(var(--muted-foreground))" }}>{rp.label}</p>
                </div>
                <span style={{ fontFamily: f, fontSize: "0.82rem", fontWeight: 700, color: pts === 3 ? CORRECT_THEME.color : WRONG_THEME.color, flexShrink: 0 }}>{pts}/3</span>
              </div>
            );
          })}
        </div>
        <p style={{ marginTop: 20, textAlign: "center", fontFamily: f, fontSize: "0.75rem", color: "hsl(var(--muted-foreground))" }}>
          Tap <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to proceed.
        </p>
      </motion.div>
    );
  }

  if (!round) return null;

  const mixLabel = result?.mix === "sync" ? "They open up" : result?.mix === "drift" ? "Mixed signal" : "Approach missed";
  const mixTheme = result?.mix === "sync" ? CORRECT_THEME : WRONG_THEME;
  const isMix = roundPhase === "mix";

  function renderSlot(i: number, slotId: string | null, stretch = false) {
    const status = roundPhase === "reveal" && result ? result.breakdown.find((b) => b.id === slotId)?.status : null;
    const isHover = hoverSlot === i && isMix;
    const slotBg =
      roundPhase === "reveal" && status === "wrong" ? WRONG_THEME.bg
        : roundPhase === "reveal" && status === "right" ? CORRECT_THEME.bg
          : slotId ? THEME.bg
            : isHover ? "color-mix(in oklab, var(--blue) 6%, var(--s2))" : "var(--s2)";
    const slotBorder =
      roundPhase === "reveal" && status === "wrong" ? WRONG_THEME.border
        : roundPhase === "reveal" && status === "right" ? CORRECT_THEME.border
        : isHover ? THEME.border
          : slotId ? THEME.border : "var(--line2)";
    const accent = roundPhase === "reveal" && status === "wrong"
      ? WRONG_THEME.color
      : roundPhase === "reveal" && status === "right"
        ? CORRECT_THEME.color
        : THEME.color;

    return (
      <div
        key={i}
        onDragOver={(e) => {
          if (!isMix) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setHoverSlot(i);
        }}
        onDragLeave={() => setHoverSlot((h) => (h === i ? null : h))}
        onDrop={(e) => handleSlotDrop(e, i)}
        onClick={() => tapSlot(i)}
        style={{
          position: "relative",
          flex: stretch ? 1 : undefined,
          minHeight: stretch ? 0 : 54,
          padding: "11px 12px 11px 16px",
          borderRadius: 11,
          border: slotId ? `1px solid ${slotBorder}` : `1px dashed ${slotBorder}`,
          background: slotBg,
          display: "flex",
          alignItems: "center",
          gap: 10,
          cursor: isMix ? "pointer" : "default",
          transition: "background 0.15s, border-color 0.15s",
          overflow: "hidden",
        }}
      >
        {(slotId || isHover) && (
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 10,
              bottom: 10,
              width: 3,
              borderRadius: "0 3px 3px 0",
              background: slotId ? accent : THEME.color,
              opacity: slotId ? 1 : 0.5,
            }}
          />
        )}
        <span style={{ fontFamily: f, fontSize: "0.62rem", fontWeight: 800, color: "hsl(var(--muted-foreground))", width: 14, flexShrink: 0 }}>
          {i + 1}
        </span>
        {slotId ? (
          <div
            draggable={isMix}
            onClick={(e) => e.stopPropagation()}
            onDragStart={(e) => {
              if (!isMix || !slotId) return;
              const payload: DragPayload = { id: slotId, from: "slot", slotIndex: i };
              e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
              e.dataTransfer.setData("text/plain", JSON.stringify(payload));
              e.dataTransfer.effectAllowed = "move";
              setDraggingId(slotId);
            }}
            onDragEnd={handleDragEnd}
            style={{ flex: 1, opacity: draggingId === slotId ? 0.45 : 1, cursor: isMix ? "grab" : "default" }}
          >
            <p style={{ margin: 0, fontFamily: f, fontSize: "0.86rem", fontWeight: 600, color: "hsl(var(--foreground))" }}>{wLabel(slotId)}</p>
            <p style={{ margin: "2px 0 0", fontFamily: f, fontSize: "0.68rem", color: "hsl(var(--muted-foreground))" }}>{CAT_LABEL[wCat(slotId)] ?? ""}</p>
          </div>
        ) : (
          <span style={{ fontFamily: f, fontSize: "0.78rem", color: isHover ? THEME.color : "hsl(var(--muted-foreground)/0.5)", fontWeight: isHover ? 600 : 400 }}>
            {isHover ? "Release to drop" : "Drop move here"}
          </span>
        )}
      </div>
    );
  }

  return (
    <motion.div key={rIdx} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ flex: 1, padding: "24px 16px 100px", maxWidth: 900, margin: "0 auto", width: "100%" }}>
      <style>{`
        @media (max-width: 639px) {
          .cm-workspace-grid { grid-template-columns: 1fr !important; min-height: auto !important; }
          .cm-workspace-col { min-height: auto !important; }
          .cm-workspace-col-left { border-right: none !important; border-bottom: 1px solid var(--line2); }
        }
      `}</style>
      <SessionProgress current={rIdx + 1} total={rounds.length} />

      {/* Buyer — full width */}
      <div style={{ ...PANEL, marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 11,
              background: THEME.bg,
              border: `1px solid ${THEME.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: f,
              fontSize: "0.72rem",
              fontWeight: 800,
              color: THEME.color,
              flexShrink: 0,
            }}
          >
            {round.prospectName.slice(0, 2).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 3 }}>
              <h2 style={{ margin: 0, fontFamily: f, fontWeight: 800, fontSize: "1.02rem", color: "hsl(var(--foreground))" }}>
                {round.prospectName}
              </h2>
              <span
                style={{
                  fontFamily: f,
                  fontSize: "0.56rem",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  padding: "3px 8px",
                  borderRadius: 99,
                  background: THEME.bg,
                  border: `1px solid ${THEME.border}`,
                  color: THEME.color,
                }}
              >
                {pv.label}
              </span>
            </div>
            <p style={{ margin: "0 0 2px", fontFamily: f, fontSize: "0.78rem", color: "hsl(var(--muted-foreground))" }}>{round.role}</p>
            <p style={{ margin: 0, fontFamily: f, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>{pv.tagline}</p>
          </div>
        </div>
        <SectionLabel>Buyer signals</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 8 }}>
          {round.cues.map((c, i) => (
            <div key={i} style={{ padding: "10px 12px", borderRadius: 10, background: "var(--s2)", border: "1px solid var(--line2)", display: "flex", gap: 8, alignItems: "flex-start" }}>
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  background: THEME.bg,
                  border: `1px solid ${THEME.border}`,
                  color: THEME.color,
                  fontFamily: f,
                  fontSize: "0.58rem",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {i + 1}
              </span>
              <p style={{ margin: 0, fontFamily: f, fontSize: "0.8rem", lineHeight: 1.5, color: "hsl(var(--foreground))" }}>{c}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Equal-height workspace */}
      <div style={{ ...PANEL, padding: 0, overflow: "hidden", marginBottom: isMix ? 14 : 0 }}>
        <div
          className="cm-workspace-grid"
          style={{
            display: "grid",
            gridTemplateColumns: isMix ? "minmax(0, 1fr) minmax(0, 1fr)" : "1fr",
            minHeight: isMix ? WORKSPACE_H : undefined,
          }}
        >
          <div
            className="cm-workspace-col cm-workspace-col-left"
            style={{
              padding: "18px 20px",
              borderRight: isMix ? "1px solid var(--line2)" : undefined,
              display: "flex",
              flexDirection: "column",
              minHeight: isMix ? WORKSPACE_H : undefined,
            }}
          >
            <SectionLabel
              right={
                <span style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 700, color: picked === 3 ? THEME.color : "hsl(var(--muted-foreground))" }}>
                  {picked} / 3
                </span>
              }
            >
              Your approach
            </SectionLabel>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8, minHeight: isMix ? 0 : undefined }}>
              {slots.map((slotId, i) => renderSlot(i, slotId, isMix))}
            </div>
          </div>

          {isMix && (
            <div className="cm-workspace-col" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", minHeight: WORKSPACE_H }}>
              <SectionLabel>Available moves</SectionLabel>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setHoverSlot("pool");
                }}
                onDragLeave={() => setHoverSlot((h) => (h === "pool" ? null : h))}
                onDrop={handlePoolDrop}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  minHeight: 0,
                  padding: pool.length === 0 || hoverSlot === "pool" ? 8 : 0,
                  borderRadius: 12,
                  border: hoverSlot === "pool" ? `1px dashed ${THEME.border}` : pool.length === 0 ? "1px dashed var(--line2)" : "1px dashed transparent",
                  background: hoverSlot === "pool" ? THEME.bg : pool.length === 0 ? "var(--s2)" : "transparent",
                  transition: "background 0.15s, border-color 0.15s",
                }}
              >
                {pool.length === 0 ? (
                  <p style={{ margin: "auto", textAlign: "center", fontFamily: f, fontSize: "0.78rem", color: "hsl(var(--muted-foreground))" }}>
                    All moves placed
                  </p>
                ) : (
                  pool.map((id) => (
                    <div key={id} style={{ flex: 1, minHeight: 0, display: "flex" }}>
                      <MoveChip
                        id={id}
                        draggable
                        fill
                        dimmed={draggingId === id}
                        onTap={() => tapPoolItem(id)}
                        onDragBegin={() => handlePoolDragStart(id)}
                        onDragFinish={handleDragEnd}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {isMix && (
        <motion.button
          type="button"
          disabled={!filled}
          whileTap={filled ? { scale: 0.98 } : undefined}
          onClick={submitMix}
          style={{
            width: "100%",
            padding: "15px",
            borderRadius: 12,
            border: "none",
            cursor: filled ? "pointer" : "not-allowed",
            fontFamily: f,
            fontWeight: 700,
            fontSize: "0.9rem",
            background: filled ? THEME.color : "var(--line2)",
            color: filled ? "white" : "hsl(var(--muted-foreground))",
            boxShadow: filled ? THEME.shadow : "none",
            marginBottom: 14,
          }}
        >
          {filled ? "Submit approach" : `${3 - picked} move${3 - picked !== 1 ? "s" : ""} remaining`}
        </motion.button>
      )}

      <AnimatePresence>
        {roundPhase === "reveal" && result && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ ...PANEL, marginTop: isMix ? 0 : 14, display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ padding: "14px 16px", borderRadius: 12, background: mixTheme.bg, border: `1px solid ${mixTheme.border}` }}>
              <p style={{ margin: "0 0 4px", fontFamily: f, fontSize: "0.62rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "hsl(var(--muted-foreground))" }}>
                Their reaction
              </p>
              <h3 style={{ margin: "0 0 10px", fontFamily: f, fontWeight: 800, fontSize: "1rem", color: mixTheme.color }}>
                {mixLabel} · {result.mix === "sync" ? "3/3" : result.mix === "drift" ? "2/3" : "0–1/3"}
              </h3>
              <p style={{ margin: "0 0 10px", fontFamily: f, fontSize: "0.9rem", fontStyle: "italic", lineHeight: 1.55, color: "hsl(var(--foreground))" }}>
                &ldquo;{result.quote}&rdquo;
              </p>
              <p style={{ margin: 0, fontFamily: f, fontSize: "0.84rem", lineHeight: 1.58, color: "hsl(var(--muted-foreground))" }}>{result.why}</p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: 8,
              }}
            >
              {result.breakdown.map((b, i) => {
                const isRight = b.status === "right";
                return (
                  <div
                    key={`${b.id}-${i}`}
                    style={{
                      padding: "11px 13px",
                      borderRadius: 10,
                      border: `1px solid ${isRight ? CORRECT_THEME.border : WRONG_THEME.border}`,
                      background: isRight ? CORRECT_THEME.bg : b.status === "wrong" ? WRONG_THEME.bg : "var(--s2)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                      <div>
                        <p style={{ margin: "0 0 2px", fontFamily: f, fontSize: "0.84rem", fontWeight: 600, color: "hsl(var(--foreground))" }}>{wLabel(b.id)}</p>
                        <p style={{ margin: 0, fontFamily: f, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>{wDesc(b.id)}</p>
                      </div>
                      <span style={{ fontFamily: f, fontSize: "0.58rem", fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: isRight ? CORRECT_THEME.color : WRONG_THEME.color, flexShrink: 0 }}>
                        {b.status === "missed" ? "needed" : b.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              {result.mix !== "sync" && (
                <button
                  type="button"
                  onClick={retryRound}
                  style={{ flex: 1, padding: "14px", borderRadius: 12, border: "1px solid var(--line2)", background: "var(--s2)", fontFamily: f, fontWeight: 600, fontSize: "0.88rem", cursor: "pointer", color: "hsl(var(--foreground))" }}
                >
                  Try again
                </button>
              )}
              <button
                type="button"
                onClick={nextRound}
                style={{
                  flex: result.mix !== "sync" ? 1 : undefined,
                  width: result.mix === "sync" ? "100%" : undefined,
                  padding: "14px",
                  borderRadius: 12,
                  border: "none",
                  background: THEME.color,
                  color: "white",
                  fontFamily: f,
                  fontWeight: 700,
                  fontSize: "0.88rem",
                  cursor: "pointer",
                  boxShadow: THEME.shadow,
                }}
              >
                {rIdx >= rounds.length - 1 ? "See results" : "Next buyer"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
