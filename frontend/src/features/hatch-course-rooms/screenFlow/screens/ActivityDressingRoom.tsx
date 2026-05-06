"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, X, Minus, ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import type { DressingRoomScreen, WardrobePersonality } from "../screenFlowTypes";
import { mockDressingRoomPayload } from "../screenFlowMockData";
import { cn } from "@/lib/utils";

// ── Data ───────────────────────────────────────────────────────────

const WARDROBE: {
  id: string;
  label: string;
  desc: string;
  cat: "content" | "pace" | "relationship" | "structure";
}[] = [
  { id: "lead_data",    label: "Lead with data",        desc: "Open with stats and proof points",           cat: "content"      },
  { id: "open_story",   label: "Open with a story",     desc: "Hook them emotionally before the pitch",     cat: "content"      },
  { id: "ask_pitch",    label: "Ask before pitching",   desc: "Let them talk first, then match",            cat: "structure"    },
  { id: "match_pace",   label: "Match their pace",      desc: "Mirror their energy and speed",              cat: "pace"         },
  { id: "give_control", label: "Give them control",     desc: "Let them set the agenda",                    cat: "pace"         },
  { id: "rapport",      label: "Build rapport first",   desc: "Warm up before business",                    cat: "relationship" },
  { id: "vision",       label: "Paint the vision",      desc: "Show what success looks like",               cat: "content"      },
  { id: "challenge",    label: "Challenge gently",      desc: "Push them to think differently",             cat: "structure"    },
  { id: "validate",     label: "Validate feelings",     desc: "Acknowledge before moving forward",          cat: "relationship" },
  { id: "team",         label: "Include their team",    desc: "Bring others into the conversation",         cat: "relationship" },
  { id: "proof",        label: "Bring social proof",    desc: "Share relevant wins and case studies",       cat: "content"      },
  { id: "time",         label: "Give them time",        desc: "Don't rush — let decisions breathe",         cat: "pace"         },
];

const CAT_META: Record<string, { label: string; accent: string; light: string; text: string }> = {
  content:      { label: "Content",   accent: "#534AB7", light: "#EEEDFE", text: "#3C3489" },
  pace:         { label: "Pace",      accent: "#BA7517", light: "#FAEEDA", text: "#854F0B" },
  relationship: { label: "Trust",     accent: "#0F6E56", light: "#E1F5EE", text: "#085041" },
  structure:    { label: "Structure", accent: "#185FA5", light: "#E6F1FB", text: "#0C447C" },
};

const FILTERS = [
  { id: "all",          label: "All"       },
  { id: "content",      label: "Content"   },
  { id: "pace",         label: "Pace"      },
  { id: "relationship", label: "Trust"     },
  { id: "structure",    label: "Structure" },
];

const PERSONALITY: Record<WardrobePersonality, {
  label: string;
  tagline: string;
  accentVar: string;
  accentTextVar: string;
}> = {
  driver:     { label: "Driver",     tagline: "Results-focused. No fluff.",          accentVar: "--sf-pers-driver-accent",     accentTextVar: "--sf-pers-driver-accent-text"     },
  expressive: { label: "Expressive", tagline: "Energetic. Needs the big picture.",   accentVar: "--sf-pers-expressive-accent", accentTextVar: "--sf-pers-expressive-accent-text" },
  analytical: { label: "Analytical", tagline: "Data-driven. Process first.",         accentVar: "--sf-pers-analytical-accent", accentTextVar: "--sf-pers-analytical-accent-text" },
  amiable:    { label: "Amiable",    tagline: "Relationship-led. Consensus needed.", accentVar: "--sf-pers-amiable-accent",    accentTextVar: "--sf-pers-amiable-accent-text"    },
};

const PANEL = "rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]";

function wLabel(id: string) { return WARDROBE.find(w => w.id === id)?.label ?? id; }
function wDesc(id: string)  { return WARDROBE.find(w => w.id === id)?.desc  ?? ""; }
function wCat(id: string)   { return WARDROBE.find(w => w.id === id)?.cat   ?? "content"; }

function score(picked: string[], correct: [string, string, string]): "open" | "ajar" | "slam" {
  const m = picked.filter(p => correct.includes(p)).length;
  return m === 3 ? "open" : m >= 2 ? "ajar" : "slam";
}

function reaction(p: WardrobePersonality, door: "open" | "ajar" | "slam"): { quote: string; why: string } {
  const M: Record<WardrobePersonality, Record<"open" | "ajar" | "slam", { quote: string; why: string }>> = {
    driver: {
      open:  { quote: "Okay — you're speaking my language. Let's go.",  why: "All three moves signalled speed, outcomes, and respect for their time. Drivers open up when they feel you're on their level." },
      ajar:  { quote: "I'll hear you out. Get to the point fast.",       why: "Two right moves bought patience, but the miss softened an approach that should have stayed sharp." },
      slam:  { quote: "This isn't the right energy. We're done.",        why: "Rapport-building and vision read as delays. Every touch needs to signal direct value." },
    },
    expressive: {
      open:  { quote: "YES. This is exactly the energy I needed.",              why: "Vision, story, and validation hit every part of how Expressives process trust. They felt understood and inspired." },
      ajar:  { quote: "I love this direction — but what's the bigger story?",   why: "Expressives need the full emotional arc before they fully commit." },
      slam:  { quote: "Whoa — I was getting excited and you went cold.",        why: "Data and process before vision kills an Expressive's momentum." },
    },
    analytical: {
      open:  { quote: "Good. I appreciate you're not rushing me.",    why: "Data, time, and asking first sent one message: you're here on their terms. That's the only way an Analytical opens." },
      ajar:  { quote: "Alright. But I'll need everything documented.", why: "Two right moves, but the miss introduced friction in their verification process." },
      slam:  { quote: "I still have twelve questions.",               why: "Story and rapport without data feel like deflection to an Analytical." },
    },
    amiable: {
      open:  { quote: "That's so refreshing. Most people just push me.", why: "Rapport, validation, and team inclusion told this Amiable: you're safe and no one will be steamrolled." },
      ajar:  { quote: "That's nice — can we loop in my colleague?",      why: "Warm but didn't go deep enough on team inclusion and validation." },
      slam:  { quote: "I'm not sure I'm ready for this yet.",            why: "Speed without warmth reads as pressure. Amiables close quietly — the worst outcome." },
    },
  };
  return M[p][door];
}

// ── Tactic card ─────────────────────────────────────────────────────

function TacticCard({
  item,
  selected,
  disabled,
  onToggle,
}: {
  item: typeof WARDROBE[number];
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const cat = CAT_META[item.cat];
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      disabled={disabled && !selected}
      whileTap={{ scale: 0.97 }}
      className={cn(
        "relative flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all duration-150",
        selected
          ? "border-[color:var(--bb)] bg-[color:var(--blue)]"
          : disabled
            ? "cursor-not-allowed border-[color:var(--line2)] bg-[color:var(--s2)] opacity-40"
            : "cursor-pointer border-[color:var(--line2)] bg-[color:var(--s2)] hover:border-[color:var(--bb)]"
      )}
    >
      {selected && (
        <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
          <Check className="h-3 w-3 text-background" strokeWidth={2.5} />
        </span>
      )}

      <span
        className="self-start rounded-md px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wider"
        style={selected
          ? { background: "rgba(255,255,255,0.16)", color: "rgba(255,255,255,0.85)" }
          : { background: cat.light, color: cat.text }
        }
      >
        {cat.label}
      </span>

      <p className={cn("text-[0.82rem] font-semibold leading-snug", selected ? "text-background" : "text-foreground")}>
        {item.label}
      </p>
      <p className={cn("text-[0.72rem] leading-relaxed", selected ? "text-background/65" : "text-muted-foreground")}>
        {item.desc}
      </p>
    </motion.button>
  );
}

// ── Slot pill ────────────────────────────────────────────────────────

function SlotPill({
  slotId,
  index,
  phase,
  status,
  onRemove,
}: {
  slotId: string | null;
  index: number;
  phase: "pick" | "reveal";
  status?: "right" | "wrong" | "missed" | null;
  onRemove: () => void;
}) {
  if (!slotId) {
    return (
      <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]">
        <span className="text-xs text-muted-foreground/40">Slot {index + 1}</span>
      </div>
    );
  }

  const cat = CAT_META[wCat(slotId)];
  const revealBg =
    status === "right"  ? "border-[hsl(var(--success)/0.32)] bg-[hsl(var(--success)/0.1)]"
    : status === "wrong"  ? "border-[hsl(var(--destructive)/0.32)] bg-[hsl(var(--destructive)/0.08)]"
    : status === "missed" ? "border-[hsl(var(--warning)/0.38)] bg-[hsl(var(--warning)/0.1)]"
    : "";

  return (
    <motion.button
      type="button"
      disabled={phase !== "pick"}
      onClick={onRemove}
      initial={{ scale: 0.92, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 24 }}
      className={cn(
        "group flex h-16 w-full flex-col items-start justify-center gap-0.5 rounded-xl border px-3.5 text-left transition-all duration-150",
        phase === "pick" ? "cursor-pointer border-[color:var(--bb)] bg-[color:var(--blue)] hover:opacity-90" : revealBg
      )}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className={cn("line-clamp-1 text-[0.75rem] font-semibold",
          phase === "pick" ? "text-background" : "text-foreground"
        )}>
          {wLabel(slotId)}
        </span>
        {phase === "pick" && (
          <X className="h-3.5 w-3.5 shrink-0 text-background/40 group-hover:text-background/80" strokeWidth={2} />
        )}
        {status === "right"  && <Check className="h-4 w-4 shrink-0 text-[hsl(var(--success))]"  strokeWidth={2.5} />}
        {status === "wrong"  && <X     className="h-4 w-4 shrink-0 text-[hsl(var(--destructive))]"    strokeWidth={2}   />}
        {status === "missed" && <Minus className="h-4 w-4 shrink-0 text-[hsl(var(--warning))]"  strokeWidth={2}   />}
      </div>
      <span
        className="rounded px-1.5 py-0.5 text-[0.58rem] font-semibold uppercase tracking-wide"
        style={phase === "pick"
          ? { background: "rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.75)" }
          : { background: cat.light, color: cat.text }
        }
      >
        {cat.label}
      </span>
    </motion.button>
  );
}

// ── Main component ──────────────────────────────────────────────────

export interface ActivityDressingRoomProps {
  screen: DressingRoomScreen;
  onComplete: (passed?: boolean) => void;
}

export function ActivityDressingRoom({ screen, onComplete }: ActivityDressingRoomProps) {
  const rounds = useMemo(
    () => (screen.payload?.rounds?.length ? screen.payload.rounds! : mockDressingRoomPayload.rounds!),
    [screen.payload?.rounds],
  );

  const [rIdx,      setRIdx]      = useState(0);
  const [slots,     setSlots]     = useState<(string | null)[]>([null, null, null]);
  const [phase,     setPhase]     = useState<"pick" | "reveal">("pick");
  const [result,    setResult]    = useState<{
    door: "open" | "ajar" | "slam";
    breakdown: { id: string; status: "right" | "wrong" | "missed" }[];
    quote: string;
    why: string;
  } | null>(null);
  const [scores,    setScores]    = useState<number[]>([]);
  const [showEnd,   setShowEnd]   = useState(false);
  const [filter,    setFilter]    = useState("all");
  const [cluesOpen, setCluesOpen] = useState(false);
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
  const pv     = PERSONALITY[round?.personality ?? "driver"];
  const filled = slots.every(Boolean);
  const picked = slots.filter(Boolean).length;

  const visible = useMemo(
    () => filter === "all" ? WARDROBE : WARDROBE.filter(w => w.cat === filter),
    [filter],
  );

  function addItem(id: string) {
    if (phase !== "pick" || slots.includes(id)) return;
    const i = slots.findIndex(s => s === null);
    if (i < 0) return;
    setSlots(p => { const n = [...p]; n[i] = id; return n; });
  }

  function removeSlot(i: number) {
    if (phase !== "pick") return;
    setSlots(p => { const n = [...p]; n[i] = null; return n; });
  }

  function removeById(id: string) {
    if (phase !== "pick") return;
    setSlots(p => {
      const i = p.indexOf(id);
      if (i < 0) return p;
      const n = [...p]; n[i] = null; return n;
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
    setPhase("reveal");
  }

  function nextRound() {
    if (rIdx >= rounds.length - 1) { setShowEnd(true); return; }
    setRIdx(i => i + 1);
    setSlots([null, null, null]);
    setPhase("pick");
    setResult(null);
    setFilter("all");
    setCluesOpen(false);
  }

  // ── End screen ──────────────────────────────────────────────────────
  if (showEnd) {
    const total = scores.reduce((a, b) => a + b, 0);
    const max   = rounds.length * 3;
    const pct   = Math.round((total / max) * 100);
    const label = pct === 100 ? "Perfect read" : pct >= 75 ? "Sharp instincts" : pct >= 50 ? "Solid — keep refining" : "Replay and retry";

    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-2xl px-4 pb-8 pt-4">
        <div className="mb-8 flex flex-col items-center gap-2 text-center">
          <div className="relative mb-2 h-24 w-24">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="34" fill="none" className="stroke-[color:var(--line2)]" strokeWidth="5" />
              <motion.circle cx="40" cy="40" r="34" fill="none" className="stroke-[color:var(--blue)]" strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 34}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 34 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 34 * (1 - pct / 100) }}
                transition={{ duration: 1.2, ease: "easeOut", delay: 0.1 }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-xl font-bold text-foreground">{pct}%</span>
            </div>
          </div>
          <h2 className="text-lg font-bold text-foreground">{label}</h2>
          <p className="text-sm text-muted-foreground">{total} / {max} points</p>
        </div>

        <div className="space-y-2">
          {rounds.map((rr, i) => {
            const rp   = PERSONALITY[rr.personality];
            const pts  = scores[i] ?? 0;
            const door = pts === 3 ? "open" : pts === 2 ? "ajar" : "slam";
            return (
              <div key={i} className="flex items-center gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
                  style={{
                    color: `hsl(var(${rp.accentTextVar}))`,
                    background: `hsl(var(${rp.accentVar}) / 0.1)`,
                  }}
                >
                  {rr.prospectName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{rr.prospectName}</p>
                  <p className="text-xs text-muted-foreground">{rp.label}</p>
                </div>
                <div className={cn("text-right text-sm font-bold",
                  door === "open" ? "text-[hsl(var(--success))]" : door === "ajar" ? "text-[hsl(var(--warning))]" : "text-[hsl(var(--destructive))]"
                )}>
                  {pts}/3
                  <div className="text-[0.6rem] font-normal uppercase tracking-wide text-muted-foreground">
                    {door === "open" ? "opened" : door === "ajar" ? "partial" : "closed"}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Tap <strong className="text-foreground">Continue</strong> below to move on.
        </p>
      </motion.div>
    );
  }

  if (!round) return null;

  const doorBorderColor =
    result?.door === "open"  ? "border-[hsl(var(--success)/0.45)]"
    : result?.door === "ajar"  ? "border-[hsl(var(--warning)/0.45)]"
    : result?.door === "slam"  ? "border-[hsl(var(--destructive)/0.45)]"
    : "border-[color:var(--line2)]";

  const doorLabel =
    result?.door === "open"  ? "They open up"
    : result?.door === "ajar"  ? "Mixed signal"
    : "Door stays shut";

  const doorLabelColor =
    result?.door === "open"  ? "text-[hsl(var(--success))]"
    : result?.door === "ajar"  ? "text-[hsl(var(--warning))]"
    : "text-[hsl(var(--destructive))]";

  // ── Active round ─────────────────────────────────────────────────────
  return (
    <motion.div
      key={rIdx}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-28 pt-2"
    >

      {/* Progress */}
      <div className="flex items-center gap-3">
        <span className="shrink-0 text-xs text-muted-foreground">{rIdx + 1} / {rounds.length}</span>
        <div className="flex flex-1 gap-1">
          {rounds.map((_, i) => (
            <div key={i} className={cn("h-1 flex-1 rounded-full transition-all duration-300",
                i < rIdx ? "bg-[color:var(--blue)]" : i === rIdx ? "bg-[color:var(--bb)]" : "bg-[color:var(--line2)]"
            )} />
          ))}
        </div>
      </div>

      {/* Buyer header */}
      <div className={PANEL}>
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
              style={{
                color: `hsl(var(${pv.accentTextVar}))`,
                background: `hsl(var(${pv.accentVar}) / 0.1)`,
              }}
            >
              {round.prospectName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h2 className="text-base font-bold text-foreground">{round.prospectName}</h2>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider"
                  style={{
                    color: `hsl(var(${pv.accentTextVar}))`,
                    background: `hsl(var(${pv.accentVar}) / 0.1)`,
                  }}
                >
                  {pv.label}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{round.role}</p>
              <p className="mt-0.5 text-[0.72rem] italic text-muted-foreground">{pv.tagline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCluesOpen(v => !v)}
            className={cn(
              "shrink-0 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors",
              cluesOpen
                ? "border-[color:var(--bb)] bg-[color:var(--blue)] text-white"
                : "border-[color:var(--line2)] bg-[color:var(--s2)] text-muted-foreground hover:border-[color:var(--bb)] hover:text-foreground"
            )}
          >
            {cluesOpen ? "Hide" : "See clues"}
          </button>
        </div>

        <AnimatePresence>
          {cluesOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="space-y-3 border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-4">
                <p className="text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground">Signals from this buyer</p>
                {round.cues.map((c, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[0.65rem] font-semibold text-muted-foreground">
                      {i + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-foreground">{c}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Outfit slots */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <p className="text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground">Your approach — pick 3</p>
          <span className={cn("text-xs font-semibold tabular-nums transition-colors",
            picked === 3 ? "text-foreground" : "text-muted-foreground"
          )}>
            {picked} / 3
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {slots.map((slotId, i) => (
            <SlotPill
              key={i}
              slotId={slotId}
              index={i}
              phase={phase}
              status={phase === "reveal" && result
                ? (result.breakdown.find(b => b.id === slotId)?.status ?? null)
                : null}
              onRemove={() => removeSlot(i)}
            />
          ))}
        </div>
      </div>

      {/* Pick phase */}
      {phase === "pick" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map(fl => (
              <button
                key={fl.id}
                type="button"
                onClick={() => setFilter(fl.id)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  filter === fl.id
                    ? "bg-[color:var(--blue)] text-white"
                    : "border border-[color:var(--line2)] bg-[color:var(--s2)] text-muted-foreground hover:border-[color:var(--bb)] hover:text-foreground"
                )}
              >
                {fl.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {visible.map(w => (
              <TacticCard
                key={w.id}
                item={w}
                selected={slots.includes(w.id)}
                disabled={picked === 3}
                onToggle={() => slots.includes(w.id) ? removeById(w.id) : addItem(w.id)}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={!filled}
            onClick={submit}
            className={cn(
              "flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-semibold transition-all",
              filled
                ? "bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] active:scale-[0.99]"
                : "cursor-not-allowed bg-muted text-muted-foreground"
            )}
          >
            {filled
              ? <> Walk in <ArrowRight className="h-4 w-4" /> </>
              : `Choose ${3 - picked} more move${3 - picked !== 1 ? "s" : ""}`
            }
          </button>
        </>
      )}

      {/* Reveal */}
      <AnimatePresence>
        {phase === "reveal" && result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="space-y-3"
          >
            {/* Door result */}
            <div className={cn("rounded-2xl border-2 bg-[color:var(--s1)]", doorBorderColor)}>
              <div className="px-5 py-4">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground">Their reaction</p>
                    <h3 className={cn("mt-0.5 text-base font-bold", doorLabelColor)}>{doorLabel}</h3>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider",
                    result.door === "open"  ? "bg-[hsl(var(--success)/0.16)] text-[hsl(var(--success))]"
                    : result.door === "ajar"  ? "bg-[hsl(var(--warning)/0.16)] text-[hsl(var(--warning))]"
                    : "bg-[hsl(var(--destructive)/0.16)] text-[hsl(var(--destructive))]"
                  )}>
                    {result.door === "open" ? "3/3 match" : result.door === "ajar" ? "2/3 match" : "0–1/3"}
                  </span>
                </div>

                <blockquote
                  className="mb-3 border-l-[3px] pl-4 text-sm italic leading-relaxed text-foreground"
                  style={{ borderColor: result.door === "open" ? "#16a34a" : result.door === "ajar" ? "#d97706" : "#dc2626" }}
                >
                  "{result.quote}"
                </blockquote>

                <p className="text-sm leading-relaxed text-muted-foreground">{result.why}</p>
              </div>
            </div>

            {/* Breakdown */}
            <div>
              <p className="mb-2 text-[0.65rem] font-bold uppercase tracking-widest text-muted-foreground">Breakdown</p>
              <div className="space-y-1.5">
                {result.breakdown.map((b, i) => {
                  const cat = CAT_META[wCat(b.id)];
                  const rowStyle =
                    b.status === "right"  ? "border-[hsl(var(--success)/0.3)] bg-[hsl(var(--success)/0.1)]"
                    : b.status === "wrong"  ? "border-[hsl(var(--destructive)/0.3)] bg-[hsl(var(--destructive)/0.08)]"
                    : "border-[hsl(var(--warning)/0.35)] bg-[hsl(var(--warning)/0.1)]";
                  const statusColor =
                    b.status === "right"  ? "text-[hsl(var(--success))]"
                    : b.status === "wrong"  ? "text-[hsl(var(--destructive))]"
                    : "text-[hsl(var(--warning))]";
                  return (
                    <motion.div
                      key={`${b.id}-${i}`}
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className={cn("flex items-center gap-3 rounded-xl border px-4 py-3", rowStyle)}
                    >
                      {b.status === "right"  ? <Check className={cn("h-3.5 w-3.5 shrink-0", statusColor)} strokeWidth={2.5} />
                       : b.status === "wrong" ? <X     className={cn("h-3.5 w-3.5 shrink-0", statusColor)} strokeWidth={2.5} />
                       :                        <Minus className={cn("h-3.5 w-3.5 shrink-0", statusColor)} strokeWidth={2.5} />}
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-foreground">{wLabel(b.id)}</p>
                        <p className="text-[0.7rem] text-muted-foreground">{wDesc(b.id)}</p>
                      </div>
                      <div className="text-right">
                        <span
                          className="rounded px-1.5 py-0.5 text-[0.58rem] font-semibold uppercase tracking-wide"
                          style={{ background: cat.light, color: cat.text }}
                        >
                          {cat.label}
                        </span>
                        <p className={cn("mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide", statusColor)}>
                          {b.status === "missed" ? "needed" : b.status}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              {result.door !== "open" && (
                <button
                  type="button"
                  onClick={() => {
                    setPhase("pick");
                    setResult(null);
                    setSlots([null, null, null]);
                    setScores(s => s.slice(0, -1));
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-[color:var(--s1)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Try again
                </button>
              )}
              <button
                type="button"
                onClick={nextRound}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl bg-[color:var(--blue)] py-3.5 text-sm font-semibold text-white transition-all hover:bg-[color:var(--blue-h)]",
                  result.door !== "open" ? "flex-1" : "w-full"
                )}
              >
                {rIdx >= rounds.length - 1
                  ? <><Sparkles className="h-3.5 w-3.5" /> See results</>
                  : <>Next buyer <ArrowRight className="h-3.5 w-3.5" /></>
                }
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}