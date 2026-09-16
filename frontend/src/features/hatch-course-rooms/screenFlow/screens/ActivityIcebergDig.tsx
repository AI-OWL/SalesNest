"use client";

import { useMemo, useState, useEffect, useRef, type CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { IcebergDigScreen } from "../screenFlowTypes";

const f = "var(--font-app)";

const THEME = {
  color: "var(--blue)",
  border: "var(--bb)",
  bg: "var(--bt)",
  shadow: "0 4px 20px color-mix(in oklab, var(--blue) 28%, transparent)",
  hoverGlow: "0 0 20px color-mix(in oklab, var(--blue) 30%, transparent)",
} as const;

const WRONG_THEME = {
  color: "var(--r)",
  border: "color-mix(in oklab, var(--r) 36%, var(--line2))",
  bg: "var(--rt)",
} as const;

const LAYER_LABELS = ["Below surface", "Deeper motive", "Bedrock truth"] as const;

type ViewPhase = "brief" | "live";

type RevealedLayer = { text: string; label: string };

const ICE_SHARDS = [
  { left: "18%", top: "22%", size: 5, delay: 0 },
  { left: "72%", top: "18%", size: 4, delay: 0.6 },
  { left: "84%", top: "38%", size: 3, delay: 1.1 },
  { left: "12%", top: "48%", size: 4, delay: 1.8 },
  { left: "58%", top: "12%", size: 3, delay: 2.3 },
] as const;

function IceShimmer({ style }: { style?: CSSProperties }) {
  return (
    <motion.div
      aria-hidden
      animate={{ x: ["-120%", "220%"] }}
      transition={{ duration: 3.2, repeat: Infinity, ease: "linear", repeatDelay: 1.4 }}
      style={{
        position: "absolute",
        inset: 0,
        background:
          "linear-gradient(105deg, transparent 35%, color-mix(in oklab, white 55%, transparent) 50%, transparent 65%)",
        opacity: 0.45,
        pointerEvents: "none",
        ...style,
      }}
    />
  );
}

function IcebergMini({ size = 88 }: { size?: number }) {
  return (
    <div style={{ position: "relative", width: size, height: size * 0.72, margin: "0 auto 18px" }}>
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          aria-hidden
          animate={{ scale: [1, 1.28, 1], opacity: [0.22, 0.05, 0.22] }}
          transition={{ duration: 3.4, repeat: Infinity, delay: i * 1.05, ease: "easeInOut" }}
          style={{
            position: "absolute",
            left: "50%",
            top: "58%",
            width: size * 0.95,
            height: size * 0.95,
            marginLeft: -(size * 0.95) / 2,
            marginTop: -(size * 0.95) / 2,
            borderRadius: "50%",
            border: `1px solid color-mix(in oklab, var(--blue) 35%, transparent)`,
          }}
        />
      ))}
      <motion.div
        animate={{ y: [0, -3, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
        style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}
      >
        <div
          style={{
            width: size * 0.38,
            height: size * 0.28,
            clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
            background:
              "linear-gradient(165deg, color-mix(in oklab, white 92%, var(--blue)) 0%, color-mix(in oklab, var(--blue) 18%, var(--s2)) 100%)",
            border: "1px solid color-mix(in oklab, var(--blue) 22%, var(--line2))",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <IceShimmer />
        </div>
        <div
          style={{
            width: size * 0.58,
            height: size * 0.22,
            marginTop: -2,
            clipPath: "polygon(8% 0%, 92% 0%, 100% 100%, 0% 100%)",
            background:
              "linear-gradient(180deg, color-mix(in oklab, var(--blue) 12%, var(--s1)) 0%, color-mix(in oklab, var(--blue) 28%, var(--s2)) 100%)",
            border: "1px solid color-mix(in oklab, var(--blue) 20%, var(--line2))",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <IceShimmer style={{ opacity: 0.35 }} />
        </div>
      </motion.div>
      <motion.div
        aria-hidden
        animate={{ x: [0, -18, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        style={{
          position: "absolute",
          left: -8,
          right: -8,
          bottom: size * 0.08,
          height: 8,
          opacity: 0.55,
        }}
      >
        <svg viewBox="0 0 120 8" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path
            fill="color-mix(in oklab, var(--blue) 35%, var(--s2))"
            d="M0,4 Q15,0 30,4 T60,4 T90,4 T120,4 L120,8 L0,8 Z"
          />
        </svg>
      </motion.div>
    </div>
  );
}

function IcebergScene({
  surfaceText,
  layers,
  totalDepth,
  frozen,
  digPulse,
  complete,
}: {
  surfaceText: string;
  layers: RevealedLayer[];
  totalDepth: number;
  frozen: boolean;
  digPulse: number;
  complete: boolean;
}) {
  const submergedMin = 108;
  const layerBlock = 58;
  const submergedHeight = submergedMin + layers.length * layerBlock + (layers.length === 0 ? 24 : 8);

  return (
    <motion.div
      animate={frozen ? { x: [0, -5, 5, -4, 4, 0] } : { x: 0 }}
      transition={frozen ? { duration: 0.45, ease: "easeInOut" } : { duration: 0.2 }}
      style={{
        borderRadius: 16,
        overflow: "hidden",
        marginBottom: 16,
        boxShadow: "0 12px 36px hsl(var(--foreground)/0.06)",
      }}
    >
      {/* Above water */}
      <div
        style={{
          position: "relative",
          padding: "16px 18px 12px",
          background:
            "linear-gradient(165deg, color-mix(in oklab, var(--blue) 6%, var(--s1)) 0%, var(--s1) 55%, var(--s2) 100%)",
        }}
      >
        {ICE_SHARDS.map((s) => (
          <motion.span
            key={`${s.left}-${s.top}`}
            aria-hidden
            animate={{ opacity: [0.15, 0.55, 0.15], y: [0, -4, 0] }}
            transition={{ duration: 3 + s.delay, repeat: Infinity, ease: "easeInOut", delay: s.delay }}
            style={{
              position: "absolute",
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              borderRadius: 2,
              transform: "rotate(45deg)",
              background: "color-mix(in oklab, white 70%, var(--blue))",
              opacity: 0.2,
            }}
          />
        ))}

        <div
          style={{
            fontFamily: f,
            fontSize: "0.62rem",
            letterSpacing: "0.12em",
            color: THEME.color,
            fontWeight: 700,
            marginBottom: 8,
            textTransform: "uppercase",
          }}
        >
          Surface signal
        </div>
        <motion.p
          key={surfaceText}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            margin: "0 0 14px",
            fontFamily: f,
            fontSize: "0.94rem",
            lineHeight: 1.58,
            color: "hsl(var(--foreground))",
            fontWeight: 600,
            fontStyle: "italic",
          }}
        >
          {surfaceText}
        </motion.p>

        <div style={{ display: "flex", justifyContent: "center", paddingBottom: 4 }}>
          <motion.div
            animate={{ y: [0, -2, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
            style={{ position: "relative", width: "46%", minWidth: 120, maxWidth: 180 }}
          >
            <div
              style={{
                height: 36,
                clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
                background:
                  "linear-gradient(165deg, color-mix(in oklab, white 88%, var(--blue)) 0%, color-mix(in oklab, var(--blue) 16%, var(--s2)) 100%)",
                border: "1px solid color-mix(in oklab, var(--blue) 24%, var(--line2))",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <IceShimmer />
            </div>
            <div
              style={{
                height: 14,
                marginTop: -1,
                clipPath: "polygon(10% 0%, 90% 0%, 100% 100%, 0% 100%)",
                background:
                  "linear-gradient(180deg, color-mix(in oklab, var(--blue) 10%, var(--s1)) 0%, color-mix(in oklab, var(--blue) 22%, var(--s2)) 100%)",
                border: "1px solid color-mix(in oklab, var(--blue) 18%, var(--line2))",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <IceShimmer style={{ opacity: 0.3 }} />
            </div>
          </motion.div>
        </div>
      </div>

      {/* Waterline */}
      <div style={{ position: "relative", height: 10, overflow: "hidden", background: "var(--s2)" }}>
        <motion.div
          aria-hidden
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
          style={{ position: "absolute", inset: 0, width: "200%", display: "flex" }}
        >
          {[0, 1].map((i) => (
            <svg key={i} viewBox="0 0 400 10" preserveAspectRatio="none" style={{ width: "50%", height: "100%" }}>
              <path
                fill="color-mix(in oklab, var(--blue) 42%, var(--s2))"
                d="M0,5 Q50,0 100,5 T200,5 T300,5 T400,5 L400,10 L0,10 Z"
              />
            </svg>
          ))}
        </motion.div>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 4,
            height: 1,
            background: "color-mix(in oklab, var(--blue) 55%, transparent)",
            opacity: 0.7,
          }}
        />
      </div>

      {/* Submerged */}
      <motion.div
        animate={{ height: submergedHeight }}
        transition={{ type: "spring", stiffness: 120, damping: 22 }}
        style={{
          position: "relative",
          overflow: "hidden",
          background:
            "linear-gradient(180deg, color-mix(in oklab, var(--blue) 28%, var(--s2)) 0%, color-mix(in oklab, var(--blue) 48%, var(--s1)) 100%)",
        }}
      >
        {[0, 1, 2].map((i) => (
          <motion.div
            key={`sonar-${i}`}
            aria-hidden
            animate={{ scale: [0.6, 1.45, 0.6], opacity: [0.28, 0.04, 0.28] }}
            transition={{ duration: 3.6, repeat: Infinity, delay: i * 1.15, ease: "easeInOut" }}
            style={{
              position: "absolute",
              left: "50%",
              top: 28,
              width: 160,
              height: 160,
              marginLeft: -80,
              borderRadius: "50%",
              border: `1px solid color-mix(in oklab, var(--blue) 45%, transparent)`,
              pointerEvents: "none",
            }}
          />
        ))}

        <AnimatePresence>
          {digPulse > 0 && (
            <motion.div
              key={digPulse}
              initial={{ scale: 0.35, opacity: 0.55 }}
              animate={{ scale: 2.2, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: "easeOut" }}
              aria-hidden
              style={{
                position: "absolute",
                left: "50%",
                top: 36,
                width: 100,
                height: 100,
                marginLeft: -50,
                borderRadius: "50%",
                border: `2px solid ${THEME.color}`,
                pointerEvents: "none",
              }}
            />
          )}
        </AnimatePresence>

        <div style={{ position: "relative", zIndex: 1, padding: "12px 14px 14px" }}>
          <div
            style={{
              fontFamily: f,
              fontSize: "0.58rem",
              fontWeight: 800,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "color-mix(in oklab, white 55%, var(--blue))",
              textAlign: "center",
              marginBottom: 10,
            }}
          >
            {complete ? "Bedrock reached" : layers.length === 0 ? "Sonar scanning…" : "What sonar found"}
          </div>

          {layers.length === 0 && !complete && (
            <motion.p
              animate={{ opacity: [0.45, 0.85, 0.45] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              style={{
                margin: "8px 0 4px",
                textAlign: "center",
                fontFamily: f,
                fontSize: "0.78rem",
                lineHeight: 1.5,
                color: "color-mix(in oklab, white 40%, var(--blue))",
              }}
            >
              Pick a probe — each right echo reveals a deeper layer.
            </motion.p>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <AnimatePresence initial={false}>
              {layers.map((layer, i) => (
                <motion.div
                  key={`${layer.label}-${i}`}
                  initial={{ opacity: 0, y: 16, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 280, damping: 26 }}
                  style={{
                    padding: "11px 13px",
                    borderRadius: 11,
                    background: "color-mix(in oklab, white 12%, var(--s1))",
                    border: `1px solid color-mix(in oklab, var(--blue) 35%, var(--line2))`,
                    backdropFilter: "blur(4px)",
                  }}
                >
                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.56rem",
                      fontWeight: 800,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: THEME.color,
                      marginBottom: 5,
                    }}
                  >
                    {layer.label}
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontFamily: f,
                      fontSize: "0.84rem",
                      lineHeight: 1.52,
                      color: "hsl(var(--foreground)/0.94)",
                    }}
                  >
                    {layer.text}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {complete && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{
                marginTop: 10,
                padding: "10px 12px",
                borderRadius: 10,
                textAlign: "center",
                background: THEME.bg,
                border: `1px solid ${THEME.border}`,
                fontFamily: f,
                fontSize: "0.78rem",
                fontWeight: 700,
                color: THEME.color,
              }}
            >
              Full depth mapped · {totalDepth}/{totalDepth} layers
            </motion.div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

export interface ActivityIcebergDigProps {
  screen: IcebergDigScreen;
  onComplete: (passed?: boolean) => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  variant?: "learner" | "admin";
}

function LayerProgress({
  depth,
  total,
  revealedCount,
}: {
  depth: number;
  total: number;
  revealedCount: number;
}) {
  const pct = total > 0 ? (revealedCount / total) * 100 : 0;

  return (
    <div
      style={{
        padding: "10px 16px",
        borderRadius: 12,
        background: "var(--s2)",
        border: "1px solid var(--line2)",
        marginBottom: 14,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
          gap: 12,
        }}
      >
        <span
          style={{
            fontFamily: f,
            fontSize: "0.7rem",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "hsl(var(--muted-foreground))",
          }}
        >
          Depth progress
        </span>
        <span style={{ fontFamily: f, fontSize: "0.72rem", fontWeight: 700, color: THEME.color }}>
          Layer {Math.min(depth + 1, total)} / {total}
        </span>
      </div>
      <div style={{ height: 5, borderRadius: 99, background: "var(--line2)", overflow: "hidden" }}>
        <motion.div
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 140, damping: 20 }}
          style={{ height: "100%", borderRadius: 99, background: THEME.color }}
        />
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        {LAYER_LABELS.slice(0, total).map((label, i) => {
          const done = i < revealedCount;
          const active = i === depth && !done;
          return (
            <span
              key={label}
              style={{
                flex: 1,
                textAlign: "center",
                fontFamily: f,
                fontSize: "0.58rem",
                fontWeight: 700,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: done || active ? THEME.color : "hsl(var(--muted-foreground)/0.55)",
              }}
            >
              {label.split(" ")[0]}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function ActivityIcebergDig({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  variant = "learner",
}: ActivityIcebergDigProps) {
  const data = useMemo(
    () => ({
      initialSurface: screen.payload?.initialSurface ?? "",
      rounds: screen.payload?.rounds ?? [],
    }),
    [screen.payload?.initialSurface, screen.payload?.rounds],
  );

  const [viewPhase, setViewPhase] = useState<ViewPhase>(variant === "admin" ? "live" : "brief");
  const [depth, setDepth] = useState(0);
  const [surfaceText, setSurfaceText] = useState(data.initialSurface);
  const [layers, setLayers] = useState<{ text: string; label: string }[]>([]);
  const [frozen, setFrozen] = useState(false);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [digPulse, setDigPulse] = useState(0);
  const completeNotifiedRef = useRef(false);
  const wrongClearRef = useRef<number | null>(null);

  const round = data.rounds[depth];
  const totalDepth = data.rounds.length;

  const howItWorks = [
    { title: "Read the surface line", detail: "Start with what the prospect says out loud." },
    { title: "Choose a probe", detail: "Pick the question that opens the next layer — not a pitch." },
    { title: "Map the real motive", detail: "Reveal what’s driving them beneath the polite answer." },
  ];

  useEffect(() => {
    if (viewPhase !== "live") return;
    setSurfaceText(data.initialSurface);
    setLayers([]);
    setDepth(0);
    setFrozen(false);
    setWrongMsg(null);
    setComplete(false);
    setDigPulse(0);
    completeNotifiedRef.current = false;
  }, [data.initialSurface, data.rounds, viewPhase]);

  useEffect(() => {
    if (!complete) {
      completeNotifiedRef.current = false;
      return;
    }
    if (completeNotifiedRef.current) return;
    completeNotifiedRef.current = true;
    onComplete(true);
  }, [complete, onComplete]);

  useEffect(() => () => {
    if (wrongClearRef.current) clearTimeout(wrongClearRef.current);
  }, []);

  function startDig() {
    setViewPhase("live");
    setSurfaceText(data.initialSurface);
    setLayers([]);
    setDepth(0);
    setFrozen(false);
    setWrongMsg(null);
    setComplete(false);
    setDigPulse(0);
    completeNotifiedRef.current = false;
  }

  function pick(correct: boolean) {
    if (frozen || complete || !round) return;
    if (!correct) {
      onWrong?.();
      setWrongMsg("That probe bounced off — try a more curious, open question.");
      setFrozen(true);
      if (wrongClearRef.current) clearTimeout(wrongClearRef.current);
      wrongClearRef.current = window.setTimeout(() => {
        wrongClearRef.current = null;
        setFrozen(false);
        setWrongMsg(null);
      }, 2200);
      return;
    }
    onCorrect?.();
    const label = LAYER_LABELS[depth] ?? LAYER_LABELS[LAYER_LABELS.length - 1]!;
    setDigPulse((n) => n + 1);
    setLayers((p) => [...p, { text: round.revealedLayerText, label }]);
    setSurfaceText(round.nextSurfaceText);
    if (depth >= data.rounds.length - 1) setComplete(true);
    else setDepth((d) => d + 1);
  }

  if (data.rounds.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: f, color: "hsl(var(--muted-foreground))" }}>No rounds configured.</p>
      </div>
    );
  }

  if (viewPhase === "brief") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          flex: 1,
          padding: "28px 20px 100px",
          maxWidth: 520,
          margin: "0 auto",
          width: "100%",
        }}
      >
        <div
          style={{
            padding: "24px 22px",
            borderRadius: 16,
            background: "var(--s1)",
            marginBottom: 16,
            boxShadow: "0 16px 40px hsl(var(--foreground)/0.06)",
          }}
        >
          <IcebergMini size={96} />

          <div style={{ textAlign: "center", marginBottom: 18 }}>
            <p
              style={{
                margin: "0 0 6px",
                fontFamily: f,
                fontSize: "0.58rem",
                fontWeight: 800,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: THEME.color,
              }}
            >
              Motivation mapping
            </p>
            <h2
              style={{
                margin: 0,
                fontFamily: f,
                fontWeight: 800,
                fontSize: "1.35rem",
                lineHeight: 1.25,
                color: "hsl(var(--foreground))",
              }}
            >
              What&apos;s Under the Surface?
            </h2>
          </div>

          <div
            style={{
              padding: "14px 16px",
              borderRadius: 12,
              background: "var(--s2)",
              border: "1px solid var(--line2)",
              marginBottom: 20,
            }}
          >
            <p
              style={{
                margin: "0 0 8px",
                fontFamily: f,
                fontSize: "0.94rem",
                fontWeight: 600,
                color: "hsl(var(--foreground))",
                lineHeight: 1.55,
              }}
            >
              Prospects rarely say what really drives them. Dig past the polite line to the motive underneath.
            </p>
            <p
              style={{
                margin: 0,
                fontFamily: f,
                fontSize: "0.86rem",
                color: "hsl(var(--muted-foreground))",
                lineHeight: 1.6,
              }}
            >
              Each round gives you a surface quote and three probes — pick the one that opens the next layer.
            </p>
          </div>

          <div
            style={{
              fontFamily: f,
              fontSize: "0.65rem",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "hsl(var(--muted-foreground))",
              marginBottom: 10,
              fontWeight: 700,
            }}
          >
            Your task
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {howItWorks.map((step, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "12px 14px",
                  borderRadius: 10,
                  background: "var(--s1)",
                  border: "1px solid var(--line2)",
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: THEME.bg,
                    border: `1px solid ${THEME.border}`,
                    color: THEME.color,
                    fontFamily: f,
                    fontSize: "0.68rem",
                    fontWeight: 800,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    marginTop: 1,
                  }}
                >
                  {i + 1}
                </span>
                <div>
                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.88rem",
                      fontWeight: 700,
                      color: "hsl(var(--foreground))",
                      lineHeight: 1.4,
                      marginBottom: 2,
                    }}
                  >
                    {step.title}
                  </div>
                  <div
                    style={{
                      fontFamily: f,
                      fontSize: "0.82rem",
                      color: "hsl(var(--muted-foreground))",
                      lineHeight: 1.5,
                    }}
                  >
                    {step.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          onClick={startDig}
          style={{
            width: "100%",
            padding: "16px",
            borderRadius: 12,
            border: "none",
            cursor: "pointer",
            fontFamily: f,
            fontWeight: 700,
            fontSize: "0.9rem",
            background: THEME.color,
            color: "white",
            boxShadow: THEME.shadow,
          }}
        >
          Begin digging
        </motion.button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "24px 16px 100px",
        width: "100%",
        overflowY: "auto",
      }}
    >
      <div style={{ width: "100%", maxWidth: 720 }}>
        <LayerProgress depth={depth} total={totalDepth} revealedCount={layers.length} />

        <AnimatePresence>
          {wrongMsg && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                background: WRONG_THEME.bg,
                border: `1px solid ${WRONG_THEME.border}`,
                fontFamily: f,
                fontSize: "0.82rem",
                fontWeight: 600,
                color: WRONG_THEME.color,
                textAlign: "center",
                marginBottom: 14,
              }}
            >
              {wrongMsg}
            </motion.div>
          )}
        </AnimatePresence>

        <IcebergScene
          surfaceText={surfaceText}
          layers={layers}
          totalDepth={totalDepth}
          frozen={frozen}
          digPulse={digPulse}
          complete={complete}
        />

        {/* Probes or completion footer */}
        {complete ? (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{
              margin: "0 0 8px",
              textAlign: "center",
              fontFamily: f,
              fontSize: "0.75rem",
              color: "hsl(var(--muted-foreground))",
            }}
          >
            Tap <strong style={{ color: "hsl(var(--foreground))" }}>Continue</strong> below to proceed.
          </motion.p>
        ) : (
          round && (
            <div>
              <div
                style={{
                  fontFamily: f,
                  fontSize: "0.65rem",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "hsl(var(--muted-foreground))",
                  fontWeight: 700,
                  marginBottom: 10,
                }}
              >
                Choose your probe
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {round.probes.map((p) => (
                  <motion.button
                    key={p.letter}
                    type="button"
                    disabled={frozen}
                    whileTap={!frozen ? { scale: 0.99 } : undefined}
                    onClick={() => pick(p.correct)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "14px 16px",
                      borderRadius: 12,
                      border: "1px solid var(--line2)",
                      background: "var(--s1)",
                      cursor: frozen ? "not-allowed" : "pointer",
                      opacity: frozen ? 0.55 : 1,
                      outline: "none",
                      transition: "border-color 0.15s, background 0.15s, box-shadow 0.15s",
                    }}
                    onMouseEnter={(e) => {
                      if (frozen) return;
                      e.currentTarget.style.borderColor = THEME.border;
                      e.currentTarget.style.background = THEME.bg;
                      e.currentTarget.style.boxShadow = THEME.hoverGlow;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = "var(--line2)";
                      e.currentTarget.style.background = "var(--s1)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <span
                      style={{
                        display: "block",
                        fontFamily: f,
                        fontSize: "0.88rem",
                        lineHeight: 1.55,
                        color: "hsl(var(--foreground)/0.92)",
                      }}
                    >
                      {p.text}
                    </span>
                  </motion.button>
                ))}
              </div>
            </div>
          )
        )}
      </div>
    </motion.div>
  );
}
