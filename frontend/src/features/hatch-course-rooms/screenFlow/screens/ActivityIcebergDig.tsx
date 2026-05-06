"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Anchor, Sparkles, ChevronRight } from "lucide-react";
import type { IcebergDigScreen } from "../screenFlowTypes";
import { mockIcebergDigPayload } from "../screenFlowMockData";
import { cn } from "@/lib/utils";

const f = "var(--font-app)";

const LAYER_META = [
  { label: "Below surface", short: "1", accentVar: "--sf-iceberg-layer1-accent", bgVar: "--sf-iceberg-layer1-bg" },
  { label: "Deeper motive", short: "2", accentVar: "--sf-iceberg-layer2-accent", bgVar: "--sf-iceberg-layer2-bg" },
  { label: "Bedrock truth", short: "3", accentVar: "--sf-iceberg-layer3-accent", bgVar: "--sf-iceberg-layer3-bg" },
] as const;

export interface ActivityIcebergDigProps {
  screen: IcebergDigScreen;
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
}

export function ActivityIcebergDig({ screen, onComplete, onWrong }: ActivityIcebergDigProps) {
  const data = useMemo(
    () => ({
      initialSurface: screen.payload?.initialSurface ?? mockIcebergDigPayload.initialSurface!,
      rounds: screen.payload?.rounds?.length ? screen.payload.rounds! : mockIcebergDigPayload.rounds!,
    }),
    [screen.payload?.initialSurface, screen.payload?.rounds],
  );

  const [depth, setDepth] = useState(0);
  const [surfaceText, setSurfaceText] = useState(data.initialSurface);
  const [layers, setLayers] = useState<{ text: string; cfg: (typeof LAYER_META)[number] }[]>([]);
  const [frozen, setFrozen] = useState(false);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const completeNotifiedRef = useRef(false);
  const wrongClearRef = useRef<number | null>(null);

  const round = data.rounds[depth];
  const totalDepth = data.rounds.length;

  useEffect(() => {
    setSurfaceText(data.initialSurface);
    setLayers([]);
    setDepth(0);
    setFrozen(false);
    setWrongMsg(null);
    setComplete(false);
    completeNotifiedRef.current = false;
  }, [data.initialSurface, data.rounds]);

  useEffect(() => {
    if (!complete) {
      completeNotifiedRef.current = false;
      return;
    }
    if (completeNotifiedRef.current) return;
    completeNotifiedRef.current = true;
    onComplete(true);
  }, [complete, onComplete]);

  function pick(letter: string, correct: boolean) {
    if (frozen || complete || !round) return;
    if (!correct) {
      onWrong?.();
      setWrongMsg("That angle bounced off — try a more curious, open probe.");
      setFrozen(true);
      if (wrongClearRef.current) clearTimeout(wrongClearRef.current);
      wrongClearRef.current = window.setTimeout(() => {
        wrongClearRef.current = null;
        setFrozen(false);
        setWrongMsg(null);
      }, 2200);
      return;
    }
    const cfg = LAYER_META[depth] ?? LAYER_META[LAYER_META.length - 1]!;
    setLayers((p) => [...p, { text: round.revealedLayerText, cfg }]);
    setSurfaceText(round.nextSurfaceText);
    if (depth >= data.rounds.length - 1) setComplete(true);
    else setDepth((d) => d + 1);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto px-4 pb-28 pt-3"
    >
      <div className="w-full max-w-5xl">
        {/* Title strip */}
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-hatchFlow-accent/25 bg-hatchFlow-accent/10 shadow-sm"
              style={{ fontFamily: f }}
            >
              <Anchor className="h-5 w-5 text-hatchFlow-accent" strokeWidth={2} />
            </div>
            <div>
              <p
                className="text-[0.65rem] font-extrabold uppercase tracking-[0.2em] text-muted-foreground"
                style={{ fontFamily: f }}
              >
                Iceberg dig
              </p>
              <h1 className="text-lg font-bold leading-tight text-foreground" style={{ fontFamily: f }}>
                What’s under the surface?
              </h1>
            </div>
          </div>
          <div
            className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[0.65rem] font-bold tabular-nums text-muted-foreground"
            style={{ fontFamily: f }}
          >
            {complete ? "Done" : `Layer ${Math.min(depth + 1, totalDepth)}/${totalDepth}`}
          </div>
        </div>

        {/* Depth timeline */}
        <div className="mb-4 flex gap-1">
          {LAYER_META.map((m, i) => {
            const done = i < layers.length;
            const active = !complete && i === depth;
            return (
              <div key={m.short} className="flex-1">
                <div
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-500",
                    done && "shadow-[0_0_12px_hsl(var(--hatch-flow-highlight)/0.35)]",
                    !done && !active && "bg-muted/80",
                  )}
                  style={
                    done
                      ? { background: `hsl(var(${m.accentVar}))` }
                      : active
                        ? { background: "hsl(var(--hatch-flow-accent))" }
                        : undefined
                  }
                />
                <p
                  className={cn(
                    "mt-1.5 text-center text-[0.58rem] font-bold uppercase tracking-wider",
                    done || active ? "text-foreground" : "text-muted-foreground/50",
                  )}
                  style={{ fontFamily: f }}
                >
                  {m.label.split(" ")[0]}
                </p>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
          {/* Main scene card */}
          <div className="relative overflow-hidden rounded-[1.35rem] border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_24px_60px_-12px_hsl(var(--foreground)/0.12)]">
            {/* Above water — airy panel */}
            <div
              className="relative px-5 pb-6 pt-5"
              style={{
                background:
                  "linear-gradient(165deg, hsl(var(--muted) / 0.35) 0%, var(--s1) 45%, color-mix(in oklab, var(--blue) 8%, transparent) 100%)",
              }}
            >
            <div className="absolute right-4 top-4 opacity-[0.07]">
              <Sparkles className="h-16 w-16 text-foreground" strokeWidth={1} />
            </div>
            <p
              className="mb-2 text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-hatchFlow-accent"
              style={{ fontFamily: f }}
            >
              Surface signal
            </p>
            <motion.p
              key={surfaceText}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative text-[0.95rem] font-semibold leading-relaxed text-foreground"
              style={{ fontFamily: f }}
            >
              {surfaceText}
            </motion.p>

            {/* Iceberg tip — abstract shape */}
            <div className="mt-5 flex justify-center">
              <motion.div
                className="relative"
                animate={{ opacity: 0.85 + (layers.length / Math.max(totalDepth, 1)) * 0.15 }}
              >
                <div
                  className="h-14 w-[42%] min-w-[120px] rounded-t-lg border border-[color:var(--line2)] bg-gradient-to-b from-[color:var(--s1)] to-[color:var(--s2)] shadow-inner"
                  style={{ clipPath: "polygon(12% 0%, 88% 0%, 100% 100%, 0% 100%)" }}
                />
              </motion.div>
            </div>
            </div>

            {/* Wave divider */}
            <div className="relative h-3 w-full bg-gradient-to-b from-transparent to-[hsl(var(--sf-iceberg-ocean-top))]">
            <svg
              className="absolute -top-px left-0 h-4 w-full text-[hsl(var(--sf-iceberg-ocean-top))]"
              preserveAspectRatio="none"
              viewBox="0 0 400 16"
            >
              <path
                fill="currentColor"
                d="M0,8 Q100,0 200,8 T400,8 L400,16 L0,16 Z"
              />
            </svg>
            </div>

            {/* Below water */}
            <div
              className="relative min-h-[140px] px-4 pb-5 pt-4"
              style={{
                background:
                  "linear-gradient(180deg, hsl(var(--sf-iceberg-ocean-top)) 0%, hsl(var(--sf-iceberg-ocean-bottom)) 100%)",
              }}
            >
            <p
              className="mb-3 text-center text-[0.55rem] font-extrabold uppercase tracking-[0.25em] text-[hsl(var(--sf-iceberg-waterline-label))]"
              style={{ fontFamily: f }}
            >
              What sonar found
            </p>

            <div className="pointer-events-none absolute inset-0 flex items-start justify-center pt-8 opacity-25">
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  className="absolute rounded-full border border-[hsl(var(--sf-iceberg-scan)/0.4)]"
                  animate={{ scale: [1, 1.35, 1], opacity: [0.15, 0.04, 0.15] }}
                  transition={{ duration: 3.5, repeat: Infinity, delay: i * 1.1, ease: "easeInOut" }}
                  style={{ width: 140, height: 140, marginLeft: -70, marginTop: -20 }}
                />
              ))}
            </div>

            <div className="relative z-[1] flex flex-col gap-2.5">
              {layers.length === 0 && (
                <p
                  className="py-6 text-center text-[0.75rem] leading-relaxed text-[hsl(var(--sf-iceberg-placeholder))]"
                  style={{ fontFamily: f }}
                >
                  Pick a probe. Each right echo reveals a deeper layer.
                </p>
              )}
              <AnimatePresence initial={false}>
                {layers.map((layer, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className="rounded-xl border border-[color:var(--line2)] px-3.5 py-3 shadow-lg"
                    style={{
                      background: `linear-gradient(135deg, hsl(var(${layer.cfg.bgVar}) / 0.92) 0%, hsl(var(${layer.cfg.bgVar}) / 0.75) 100%)`,
                      boxShadow: `0 8px 32px -8px hsl(var(${layer.cfg.accentVar}) / 0.35)`,
                    }}
                  >
                    <div
                      className="mb-1 flex items-center gap-2"
                      style={{ fontFamily: f }}
                    >
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-wider text-white/95"
                        style={{ background: `hsl(var(${layer.cfg.accentVar}) / 0.55)` }}
                      >
                        {layer.cfg.label}
                      </span>
                    </div>
                    <p
                      className="text-[0.82rem] leading-snug text-[hsl(var(--sf-iceberg-layer-text))]"
                      style={{ fontFamily: f }}
                    >
                      {layer.text}
                    </p>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            </div>
          </div>

          {/* Side panel: probes + feedback */}
          <div className="rounded-[1.35rem] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 shadow-sm">
            <AnimatePresence>
              {wrongMsg && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0 }}
                  className="mb-4 overflow-hidden rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3"
                >
                  <p className="mb-3 text-sm leading-relaxed text-destructive" style={{ fontFamily: f }}>
                    {wrongMsg}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (wrongClearRef.current) {
                        clearTimeout(wrongClearRef.current);
                        wrongClearRef.current = null;
                      }
                      setFrozen(false);
                      setWrongMsg(null);
                    }}
                    className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted/50"
                    style={{ fontFamily: f }}
                  >
                    Try again
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {!complete && round && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <p
                  className="mb-3 text-[0.6rem] font-extrabold uppercase tracking-[0.16em] text-muted-foreground"
                  style={{ fontFamily: f }}
                >
                  Choose your probe
                </p>
                <div className="flex flex-col gap-2.5">
                  {round.probes.map((p) => (
                    <motion.button
                      key={p.letter}
                      type="button"
                      disabled={frozen}
                      whileHover={!frozen ? { scale: 1.01 } : undefined}
                      whileTap={!frozen ? { scale: 0.99 } : undefined}
                      onClick={() => pick(p.letter, p.correct)}
                      className={cn(
                        "group flex w-full items-start gap-3 rounded-2xl border p-4 text-left shadow-sm transition-colors",
                        "border-[color:var(--line2)] bg-[color:var(--s2)]",
                        !frozen && "hover:border-[color:var(--bb)] hover:bg-[color:var(--s1)]",
                        frozen && "cursor-not-allowed opacity-55",
                      )}
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)] text-sm font-extrabold text-white shadow-md"
                        style={{ fontFamily: f }}
                      >
                        {p.letter}
                      </span>
                      <span
                        className="flex-1 pt-1 text-[0.88rem] font-medium leading-snug text-foreground"
                        style={{ fontFamily: f }}
                      >
                        {p.text}
                      </span>
                      <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]" />
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

            <AnimatePresence>
              {complete && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-success/35 bg-gradient-to-br from-success/15 via-[color:var(--s1)] to-[color:var(--s1)] p-6 text-center shadow-lg"
                >
                  <div
                    className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success/20 text-success"
                  >
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="text-lg font-extrabold text-foreground" style={{ fontFamily: f }}>
                    Full depth mapped
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground" style={{ fontFamily: f }}>
                    You traced the story from what they say in public to what actually drives them.
                  </p>
                  <p className="mt-4 text-xs text-muted-foreground" style={{ fontFamily: f }}>
                    Tap <strong className="text-foreground">Continue</strong> below to go on.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
