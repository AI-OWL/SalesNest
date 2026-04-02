"use client";

import { useMemo, useState, useEffect, useId } from "react";
import { motion, AnimatePresence, useAnimationControls } from "framer-motion";
import { Anchor, ChevronDown, Snowflake, Layers } from "lucide-react";
import type { IcebergDigScreen } from "../screenFlowTypes";
import { mockIcebergDigPayload } from "../screenFlowMockData";

const fontApp = "var(--font-app)";

const LAYER_COLORS = [
  { border: "hsl(var(--primary))", bg: "hsl(var(--primary) / 0.12)", text: "hsl(var(--primary))" },
  { border: "hsl(200 80% 60%)", bg: "hsl(200 80% 60% / 0.12)", text: "hsl(200 80% 70%)" },
  { border: "hsl(280 70% 65%)", bg: "hsl(280 70% 65% / 0.12)", text: "hsl(280 70% 75%)" },
];

// Animated bubble component
function Bubble({ x, delay, size }: { x: number; delay: number; size: number }) {
  return (
    <motion.div
      style={{
        position: "absolute",
        left: `${x}%`,
        bottom: 0,
        width: size,
        height: size,
        borderRadius: "50%",
        border: "1px solid hsl(200 60% 70% / 0.25)",
        background: "hsl(200 60% 85% / 0.06)",
      }}
      animate={{ y: [-10, -120], opacity: [0, 0.5, 0] }}
      transition={{ duration: 3 + Math.random() * 2, delay, repeat: Infinity, ease: "easeOut" }}
    />
  );
}

// Realistic iceberg SVG
function IcebergSVG({ uid, revealed }: { uid: string; revealed: number }) {
  const totalLayers = 3;
  const revealPct = revealed / totalLayers;

  return (
    <svg
      viewBox="0 0 500 320"
      style={{ width: "100%", display: "block", filter: "drop-shadow(0 20px 40px hsl(210 60% 5% / 0.6))" }}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        {/* Sky gradient */}
        <linearGradient id={`sky-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="hsl(215 35% 18%)" />
          <stop offset="100%" stopColor="hsl(210 40% 22%)" />
        </linearGradient>

        {/* Ice surface gradient — crisp whites/blues */}
        <linearGradient id={`iceSurface-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="hsl(200 40% 97%)" />
          <stop offset="30%" stopColor="hsl(205 35% 90%)" />
          <stop offset="70%" stopColor="hsl(210 30% 82%)" />
          <stop offset="100%" stopColor="hsl(215 28% 75%)" />
        </linearGradient>

        {/* Ice left face */}
        <linearGradient id={`iceLeft-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="hsl(210 30% 78%)" />
          <stop offset="100%" stopColor="hsl(205 35% 88%)" />
        </linearGradient>

        {/* Ice right face — shadow */}
        <linearGradient id={`iceRight-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="hsl(215 28% 72%)" />
          <stop offset="100%" stopColor="hsl(220 25% 60%)" />
        </linearGradient>

        {/* Submerged ice — deep blue tinted */}
        <linearGradient id={`iceDeep-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="hsl(210 55% 55% / 0.75)" />
          <stop offset="40%" stopColor="hsl(215 60% 42% / 0.65)" />
          <stop offset="100%" stopColor="hsl(220 65% 28% / 0.55)" />
        </linearGradient>

        {/* Ocean gradient */}
        <linearGradient id={`ocean-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="hsl(205 55% 30%)" />
          <stop offset="35%" stopColor="hsl(210 60% 22%)" />
          <stop offset="70%" stopColor="hsl(215 65% 15%)" />
          <stop offset="100%" stopColor="hsl(220 70% 8%)" />
        </linearGradient>

        {/* Revealed glow */}
        <radialGradient id={`glow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="hsl(var(--primary) / 0.2)" />
          <stop offset="100%" stopColor="hsl(var(--primary) / 0)" />
        </radialGradient>

        {/* Clip for submerged portion */}
        <clipPath id={`submerge-${uid}`}>
          <rect x="0" y="130" width="500" height="190" />
        </clipPath>

        {/* Wave mask */}
        <clipPath id={`aboveWater-${uid}`}>
          <rect x="0" y="0" width="500" height="132" />
        </clipPath>

        {/* Shimmer */}
        <filter id={`shimmer-${uid}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
          <feBlend in="SourceGraphic" mode="overlay" result="blend" />
        </filter>
      </defs>

      {/* Sky */}
      <rect x="0" y="0" width="500" height="132" fill={`url(#sky-${uid})`} />

      {/* Ocean */}
      <rect x="0" y="132" width="500" height="188" fill={`url(#ocean-${uid})`} />

      {/* Underwater subtle grid lines */}
      {[150, 180, 210, 240, 270, 300].map((y, i) => (
        <line
          key={i}
          x1="0"
          y1={y}
          x2="500"
          y2={y}
          stroke="hsl(200 50% 60% / 0.05)"
          strokeWidth="1"
        />
      ))}

      {/* Submerged iceberg bulk — large, realistic */}
      <motion.g
        clipPath={`url(#submerge-${uid})`}
        initial={{ opacity: 0.3 }}
        animate={{ opacity: 0.3 + revealPct * 0.5 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
      >
        {/* Main submerged mass */}
        <path
          d="M185 130 L315 130 L360 170 L380 210 L370 250 L340 290 L300 315 L250 320 L200 315 L160 290 L130 250 L120 210 L140 170 Z"
          fill={`url(#iceDeep-${uid})`}
          stroke="hsl(210 50% 65% / 0.2)"
          strokeWidth="1"
        />
        {/* Inner facets */}
        <path
          d="M200 140 L300 140 L340 175 L355 215 L330 270 L280 305 L220 305 L170 270 L145 215 L160 175 Z"
          fill="hsl(215 55% 45% / 0.3)"
        />
        <path
          d="M220 150 L280 150 L315 185 L320 230 L295 275 L250 295 L205 275 L180 230 L185 185 Z"
          fill="hsl(220 60% 35% / 0.2)"
        />

        {/* Glow effect when revealed */}
        <motion.rect
          x="100"
          y="130"
          width="300"
          height="190"
          fill={`url(#glow-${uid})`}
          animate={{ opacity: revealPct * 0.8 }}
          transition={{ duration: 0.8 }}
        />
      </motion.g>

      {/* Above-water iceberg tip */}
      <g clipPath={`url(#aboveWater-${uid})`}>
        {/* Main ice face */}
        <path
          d="M250 22 L330 75 L340 110 L315 130 L185 130 L160 110 L170 75 Z"
          fill={`url(#iceSurface-${uid})`}
          stroke="hsl(210 25% 85%)"
          strokeWidth="0.8"
        />
        {/* Left shadow face */}
        <path
          d="M250 22 L170 75 L160 110 L185 130 L220 125 L230 80 Z"
          fill={`url(#iceLeft-${uid})`}
          opacity="0.7"
        />
        {/* Right shadow face */}
        <path
          d="M250 22 L330 75 L340 110 L315 130 L280 125 L270 80 Z"
          fill={`url(#iceRight-${uid})`}
          opacity="0.6"
        />
        {/* Highlight crack lines */}
        <path d="M250 28 L260 65 L255 95 L250 130" stroke="hsl(210 20% 92%)" strokeWidth="0.5" opacity="0.6" fill="none" />
        <path d="M290 60 L295 90 L300 115" stroke="hsl(210 20% 88%)" strokeWidth="0.4" opacity="0.4" fill="none" />
        <path d="M210 62 L205 92 L200 115" stroke="hsl(210 20% 88%)" strokeWidth="0.4" opacity="0.4" fill="none" />
        {/* Snow glint at peak */}
        <ellipse cx="250" cy="24" rx="8" ry="3" fill="white" opacity="0.8" />
      </g>

      {/* Waterline wave — animated */}
      <motion.path
        d="M0 132 Q62 127 125 132 Q187 137 250 132 Q312 127 375 132 Q437 137 500 132 L500 136 Q437 141 375 136 Q312 131 250 136 Q187 141 125 136 Q62 131 0 136 Z"
        fill="hsl(200 60% 55% / 0.35)"
        animate={{ d: [
          "M0 132 Q62 127 125 132 Q187 137 250 132 Q312 127 375 132 Q437 137 500 132 L500 136 Q437 141 375 136 Q312 131 250 136 Q187 141 125 136 Q62 131 0 136 Z",
          "M0 134 Q62 129 125 134 Q187 139 250 134 Q312 129 375 134 Q437 139 500 134 L500 138 Q437 143 375 138 Q312 133 250 138 Q187 143 125 138 Q62 133 0 138 Z",
          "M0 132 Q62 127 125 132 Q187 137 250 132 Q312 127 375 132 Q437 137 500 132 L500 136 Q437 141 375 136 Q312 131 250 136 Q187 141 125 136 Q62 131 0 136 Z",
        ]}}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Waterline shimmer */}
      <motion.path
        d="M0 130 Q125 125 250 130 Q375 135 500 130"
        stroke="hsl(200 80% 80% / 0.6)"
        strokeWidth="1.5"
        fill="none"
        animate={{ strokeOpacity: [0.3, 0.8, 0.3] }}
        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* WATERLINE label */}
      <text
        x="250"
        y="122"
        textAnchor="middle"
        fontSize="7"
        letterSpacing="3"
        fill="hsl(200 70% 75% / 0.7)"
        fontFamily="var(--font-app)"
        fontWeight="800"
      >
        WATERLINE
      </text>
    </svg>
  );
}

export interface ActivityIcebergDigProps {
  screen: IcebergDigScreen;
  onComplete: () => void;
  onWrong?: () => void;
}

export function ActivityIcebergDig({ screen, onComplete, onWrong }: ActivityIcebergDigProps) {
  const uid = useId().replace(/:/g, "");
  const data = useMemo(
    () => ({
      initialSurface: screen.payload?.initialSurface ?? mockIcebergDigPayload.initialSurface!,
      rounds: screen.payload?.rounds?.length ? screen.payload.rounds! : mockIcebergDigPayload.rounds!,
    }),
    [screen.payload?.initialSurface, screen.payload?.rounds],
  );

  const [depth, setDepth] = useState(0);
  const [surfaceText, setSurfaceText] = useState(data.initialSurface);
  const [belowLayers, setBelowLayers] = useState<string[]>([]);
  const [frozen, setFrozen] = useState(false);
  const [wrongLetter, setWrongLetter] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [justRevealed, setJustRevealed] = useState(false);

  const round = data.rounds[depth];

  useEffect(() => {
    setSurfaceText(data.initialSurface);
    setBelowLayers([]);
    setDepth(0);
    setFrozen(false);
    setWrongLetter(null);
    setComplete(false);
  }, [data.initialSurface, data.rounds]);

  function pickProbe(letter: string, correct: boolean) {
    if (frozen || complete || !round) return;
    if (!correct) {
      setWrongLetter(letter);
      setFrozen(true);
      onWrong?.();
      window.setTimeout(() => { setFrozen(false); setWrongLetter(null); }, 2200);
      return;
    }
    setJustRevealed(true);
    window.setTimeout(() => setJustRevealed(false), 800);
    setBelowLayers((prev) => [...prev, round.revealedLayerText]);
    setSurfaceText(round.nextSurfaceText);
    if (depth >= data.rounds.length - 1) {
      setComplete(true);
    } else {
      setDepth((d) => d + 1);
    }
  }

  const bubbles = useMemo(() =>
    Array.from({ length: 12 }, (_, i) => ({
      x: 10 + (i * 7.5) % 80,
      delay: (i * 0.4) % 3,
      size: 4 + (i % 4) * 2,
    })),
  []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "16px 14px 100px",
        width: "100%",
        overflowY: "auto",
        background: "radial-gradient(ellipse 120% 60% at 50% -5%, hsl(210 60% 12% / 0.6), transparent 60%), hsl(var(--background))",
      }}
    >
      <div style={{ width: "100%", maxWidth: 540 }}>

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 16,
            padding: "12px 16px",
            borderRadius: 16,
            border: "1px solid hsl(var(--border))",
            background: "linear-gradient(135deg, hsl(var(--card)) 0%, hsl(210 40% 12% / 0.5) 100%)",
            boxShadow: "0 4px 24px hsl(var(--foreground) / 0.06), inset 0 1px 0 hsl(200 60% 70% / 0.08)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 42, height: 42, borderRadius: 13,
              background: "linear-gradient(145deg, hsl(210 60% 20%), hsl(210 50% 14%))",
              border: "1px solid hsl(210 50% 35% / 0.4)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 16px hsl(210 60% 40% / 0.2)",
            }}>
              <Anchor size={20} style={{ color: "hsl(200 80% 65%)" }} />
            </div>
            <div>
              <div style={{ fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.16em", fontWeight: 800, color: "hsl(200 60% 55%)", textTransform: "uppercase" }}>
                Iceberg Dig
              </div>
              <div style={{ fontFamily: fontApp, fontSize: "0.86rem", fontWeight: 700, color: "hsl(var(--foreground))", marginTop: 2 }}>
                Probe below the surface
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
            <span style={{ fontFamily: fontApp, fontSize: "0.72rem", fontWeight: 800, color: "hsl(200 70% 60%)" }}>
              Layer {Math.min(depth + 1, data.rounds.length)} / {data.rounds.length}
            </span>
            <div style={{ display: "flex", gap: 5 }}>
              {data.rounds.map((_, i) => (
                <motion.div
                  key={i}
                  animate={{ width: i < belowLayers.length || (i === belowLayers.length && complete) ? 24 : 8 }}
                  style={{
                    height: 6, borderRadius: 99,
                    background: i < belowLayers.length
                      ? LAYER_COLORS[i]?.border ?? "hsl(var(--primary))"
                      : i === depth && !complete
                        ? "hsl(200 70% 60%)"
                        : "hsl(var(--muted) / 0.4)",
                    boxShadow: i < belowLayers.length ? `0 0 6px ${LAYER_COLORS[i]?.border}` : "none",
                    transition: "background 0.3s",
                  }}
                />
              ))}
            </div>
          </div>
        </motion.div>

        {/* Surface text */}
        <motion.div
          style={{
            marginBottom: 0,
            padding: "16px 18px",
            borderRadius: "18px 18px 0 0",
            border: "1px solid hsl(var(--border))",
            borderBottom: "none",
            background: "linear-gradient(180deg, hsl(215 35% 16%) 0%, hsl(215 40% 20%) 100%)",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div style={{
            position: "absolute", inset: 0,
            backgroundImage: "radial-gradient(circle at 80% 50%, hsl(210 60% 30% / 0.15), transparent 60%)",
          }} />
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <span style={{ fontFamily: fontApp, fontSize: "0.52rem", letterSpacing: "0.18em", fontWeight: 800, color: "hsl(215 50% 60%)", textTransform: "uppercase" }}>
              Surface
            </span>
            <ChevronDown size={11} style={{ color: "hsl(215 50% 55%)" }} />
          </div>
          <motion.p
            key={surfaceText}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
            style={{
              margin: 0, position: "relative", zIndex: 1,
              fontFamily: fontApp,
              fontSize: "clamp(0.88rem, 2.6vw, 1rem)",
              lineHeight: 1.6, fontWeight: 600,
              color: "hsl(var(--foreground))",
            }}
          >
            {surfaceText}
          </motion.p>
        </motion.div>

        {/* Iceberg visual */}
        <div style={{ position: "relative", borderRadius: "0", overflow: "hidden", border: "1px solid hsl(var(--border))", borderTop: "none", borderBottom: "none" }}>
          <IcebergSVG uid={uid} revealed={belowLayers.length} />

          {/* Bubble particles */}
          <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
            {bubbles.map((b, i) => (
              <Bubble key={i} x={b.x} delay={b.delay} size={b.size} />
            ))}
          </div>

          {/* Frozen overlay */}
          <AnimatePresence>
            {frozen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={{
                  position: "absolute", inset: 0, zIndex: 10,
                  background: "linear-gradient(145deg, hsl(200 70% 8% / 0.92), hsl(220 60% 5% / 0.88))",
                  backdropFilter: "blur(4px)",
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12,
                  border: "1px solid hsl(200 60% 45% / 0.3)",
                }}
              >
                <motion.div
                  animate={{ rotate: [0, 15, -15, 0], scale: [1, 1.1, 0.95, 1] }}
                  transition={{ duration: 0.7, repeat: 2 }}
                >
                  <Snowflake style={{ width: 52, height: 52, color: "hsl(200 80% 65%)", filter: "drop-shadow(0 0 16px hsl(200 80% 55%))" }} />
                </motion.div>
                <div style={{
                  fontFamily: fontApp, fontWeight: 900, letterSpacing: "0.2em",
                  fontSize: "1rem", color: "hsl(200 80% 70%)",
                  textShadow: "0 0 20px hsl(200 80% 55%)",
                }}>
                  DEAL FROZEN
                </div>
                <div style={{
                  fontFamily: fontApp, fontSize: "0.8rem", color: "hsl(200 40% 60%)",
                  textAlign: "center", padding: "0 28px", lineHeight: 1.5,
                }}>
                  Pitch or surface questions too early — thaw and try an open probe.
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Below water layers panel */}
        <div style={{
          borderRadius: "0 0 18px 18px",
          border: "1px solid hsl(var(--border))",
          borderTop: "none",
          background: "linear-gradient(180deg, hsl(215 55% 12%), hsl(220 65% 8%))",
          padding: "16px",
          minHeight: 100,
          position: "relative",
          overflow: "hidden",
        }}>
          <div style={{
            position: "absolute", inset: 0,
            backgroundImage: "repeating-linear-gradient(90deg, transparent, transparent 40px, hsl(200 50% 60% / 0.02) 40px, hsl(200 50% 60% / 0.02) 41px)",
          }} />

          <div style={{
            fontFamily: fontApp, fontSize: "0.5rem", letterSpacing: "0.18em",
            fontWeight: 800, color: "hsl(200 50% 50%)", textTransform: "uppercase", marginBottom: 12,
          }}>
            Below Water · Motivation
          </div>

          {belowLayers.length === 0 && (
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "center",
              height: 60, gap: 8,
            }}>
              <Layers size={14} style={{ color: "hsl(210 40% 40%)" }} />
              <span style={{ fontFamily: fontApp, fontSize: "0.8rem", color: "hsl(210 40% 40%)", fontStyle: "italic" }}>
                Probe above to reveal hidden motivation...
              </span>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 10, position: "relative", zIndex: 1 }}>
            <AnimatePresence>
              {belowLayers.map((layer, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20, filter: "blur(6px)", scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)", scale: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 22, delay: 0.05 }}
                  style={{
                    padding: "13px 15px 13px 18px",
                    borderRadius: 13,
                    background: "hsl(215 45% 10% / 0.8)",
                    backdropFilter: "blur(8px)",
                    border: `1px solid ${LAYER_COLORS[i]?.border ?? "hsl(var(--border))"}40`,
                    borderLeft: `3px solid ${LAYER_COLORS[i]?.border ?? "hsl(var(--primary))"}`,
                    boxShadow: `0 4px 20px hsl(220 60% 5% / 0.4), 0 0 0 1px ${LAYER_COLORS[i]?.bg ?? "transparent"}`,
                  }}
                >
                  <span style={{
                    fontFamily: fontApp, fontSize: "0.52rem", letterSpacing: "0.12em",
                    fontWeight: 800, color: LAYER_COLORS[i]?.text ?? "hsl(var(--primary))",
                    display: "block", marginBottom: 6, textTransform: "uppercase",
                    opacity: 0.8,
                  }}>
                    Layer {i + 1}
                  </span>
                  <span style={{
                    fontFamily: fontApp, fontSize: "0.85rem", lineHeight: 1.55,
                    color: "hsl(200 20% 92%)",
                  }}>
                    {layer}
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        {/* Probe choices */}
        {!complete && round && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            style={{ marginTop: 20 }}
          >
            <div style={{
              fontFamily: fontApp, fontSize: "0.58rem", letterSpacing: "0.14em",
              fontWeight: 800, color: "hsl(var(--muted-foreground))", marginBottom: 12,
              textTransform: "uppercase",
            }}>
              Choose a probe
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {round.probes.map((p) => {
                const isWrong = wrongLetter === p.letter;
                return (
                  <motion.button
                    key={p.letter}
                    type="button"
                    disabled={frozen}
                    onClick={() => pickProbe(p.letter, p.correct)}
                    animate={isWrong ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : {}}
                    transition={isWrong ? { duration: 0.45 } : undefined}
                    whileHover={!frozen ? { x: 4, boxShadow: "0 6px 24px hsl(var(--primary) / 0.15)" } : {}}
                    whileTap={!frozen ? { scale: 0.99 } : {}}
                    style={{
                      display: "flex", gap: 14, alignItems: "flex-start",
                      textAlign: "left", padding: "14px 16px",
                      borderRadius: 14,
                      border: isWrong
                        ? "1.5px solid hsl(var(--destructive) / 0.6)"
                        : "1px solid hsl(var(--border))",
                      background: isWrong
                        ? "linear-gradient(135deg, hsl(var(--destructive) / 0.1), hsl(var(--card)))"
                        : "linear-gradient(145deg, hsl(var(--card)), hsl(var(--muted) / 0.15))",
                      cursor: frozen ? "wait" : "pointer",
                      outline: "none",
                      fontFamily: fontApp, fontSize: "0.86rem",
                      lineHeight: 1.45, color: "hsl(var(--foreground))",
                      boxShadow: isWrong
                        ? "0 0 24px hsl(var(--destructive) / 0.15)"
                        : "0 2px 12px hsl(var(--foreground) / 0.04)",
                      transition: "border-color 0.2s, background 0.2s",
                    }}
                  >
                    <span style={{
                      width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                      background: isWrong
                        ? "hsl(var(--destructive) / 0.2)"
                        : "linear-gradient(145deg, hsl(var(--primary) / 0.2), hsl(var(--muted) / 0.3))",
                      border: "1px solid hsl(var(--border))",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontWeight: 900, color: isWrong ? "hsl(var(--destructive))" : "hsl(var(--primary))",
                      fontFamily: fontApp,
                    }}>
                      {p.letter}
                    </span>
                    <span style={{ paddingTop: 6 }}>{p.text}</span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* Complete state */}
        <AnimatePresence>
          {complete && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 20 }}
              style={{
                marginTop: 22, padding: "26px 22px",
                borderRadius: 20,
                border: "1px solid hsl(var(--success) / 0.3)",
                background: "linear-gradient(160deg, hsl(var(--success) / 0.1) 0%, hsl(var(--card)) 55%, hsl(var(--success) / 0.05) 100%)",
                textAlign: "center",
                boxShadow: "0 12px 48px hsl(var(--success) / 0.1)",
              }}
            >
              <motion.div
                initial={{ scale: 0, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.1 }}
                style={{ fontSize: "2.8rem", marginBottom: 12 }}
              >
                🧊💡
              </motion.div>
              <div style={{
                fontFamily: fontApp, fontWeight: 900, fontSize: "1.15rem",
                color: "hsl(var(--success))", marginBottom: 10,
              }}>
                Full depth reached
              </div>
              <p style={{
                margin: "0 0 20px", fontFamily: fontApp, fontSize: "0.88rem",
                lineHeight: 1.65, color: "hsl(var(--foreground) / 0.85)",
              }}>
                You surfaced three layers: protection → stakeholders → personal risk. That&apos;s real discovery.
              </p>
              <motion.button
                type="button"
                whileHover={{ y: -2, boxShadow: "0 10px 28px hsl(var(--success) / 0.3)" }}
                whileTap={{ scale: 0.98 }}
                onClick={onComplete}
                style={{
                  width: "100%", padding: "15px", borderRadius: 13, border: "none",
                  cursor: "pointer", fontFamily: fontApp, fontWeight: 800,
                  fontSize: "0.9rem", letterSpacing: "0.04em",
                  background: "linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))",
                  color: "hsl(var(--success-foreground))",
                }}
              >
                Continue
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}