"use client";

import { useState, useMemo, useEffect, useRef, forwardRef } from "react";
import { motion } from "framer-motion";
import type { SignalDecoderScreen } from "../screenFlowTypes";

export interface SignalWireDecoderProps {
  screen: SignalDecoderScreen;
  onComplete: () => void;
  onWrong?: () => void;
  onCorrect?: () => void;
}

// Uses global design tokens — single page background, card for content
const fontApp = "var(--font-app)";

export function SignalWireDecoder({
  screen,
  onComplete,
  onWrong,
  onCorrect,
}: SignalWireDecoderProps) {
  const payload = screen?.payload;
  const signals = Array.isArray(payload?.signals) ? payload.signals : [];
  const meanings = Array.isArray(payload?.meanings) ? payload.meanings : [];
  const pairs = useMemo(
    () => (Array.isArray(payload?.pairs) ? payload.pairs : []),
    [payload?.pairs]
  );

  const [leftSelected, setLeftSelected] = useState<number | null>(null);
  const [matches,      setMatches]      = useState<Map<number, number>>(new Map());
  const [wrongPair,    setWrongPair]    = useState<[number, number] | null>(null);

  const arenaRef  = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leftRefs  = useRef<(HTMLDivElement | null)[]>([]);
  const rightRefs = useRef<(HTMLDivElement | null)[]>([]);

  const pairSet = useMemo(() => new Set(pairs.map(([a, b]) => `${a}-${b}`)), [pairs]);
  const isCorrect  = (s: number, m: number) => pairSet.has(`${s}-${m}`);
  const allMatched = pairs.length > 0 && matches.size === pairs.length;

  useEffect(() => { if (allMatched) onComplete(); }, [allMatched, onComplete]);

  // ── Draw bezier wires (stroke color from theme) ───────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    const arena  = arenaRef.current;
    if (!canvas || !arena) return;

    canvas.width  = arena.offsetWidth;
    canvas.height = arena.offsetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const blueVar = getComputedStyle(document.documentElement).getPropertyValue("--blue").trim();
    const wireColor = blueVar || "#3b82f6";
    const wireShadow = blueVar
      ? `color-mix(in oklab, ${blueVar} 60%, transparent)`
      : "hsla(210, 70%, 55%, 0.6)";

    const arenaRect = arena.getBoundingClientRect();

    matches.forEach((mIdx, sIdx) => {
      const lEl = leftRefs.current[sIdx];
      const rEl = rightRefs.current[mIdx];
      if (!lEl || !rEl) return;

      const lRect = lEl.getBoundingClientRect();
      const rRect = rEl.getBoundingClientRect();

      const x1 = lRect.right  - arenaRect.left;
      const y1 = lRect.top    - arenaRect.top + lRect.height / 2;
      const x2 = rRect.left   - arenaRect.left;
      const y2 = rRect.top    - arenaRect.top + rRect.height / 2;
      const cx = (x1 + x2) / 2;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(cx, y1, cx, y2, x2, y2);
      ctx.strokeStyle = wireColor;
      ctx.lineWidth   = 2;
      ctx.lineCap     = "round";
      ctx.shadowColor = wireShadow;
      ctx.shadowBlur  = 6;
      ctx.stroke();
      ctx.shadowBlur  = 0;
    });
  }, [matches]);

  useEffect(() => {
    const handler = () => setMatches((m) => new Map(m));
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  function handleLeftClick(i: number) {
    if (matches.has(i)) return;
    setLeftSelected(i === leftSelected ? null : i);
  }

  function handleRightClick(j: number) {
    if (leftSelected === null) return;
    if (matches.has(leftSelected)) { setLeftSelected(null); return; }
    if (isCorrect(leftSelected, j)) {
      setMatches((prev) => new Map(prev).set(leftSelected, j));
      setLeftSelected(null);
      onCorrect?.();
    } else {
      setWrongPair([leftSelected, j]);
      onWrong?.();
      setTimeout(() => setWrongPair(null), 400);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px 100px",
        width: "100%",
      }}
    >
      {/* Wire arena */}
      <div
        ref={arenaRef}
        style={{
          width: "100%",
          maxWidth: 960,
          position: "relative",
          userSelect: "none",
          padding: "8px 0",
        }}
      >
        {/* canvas — bezier wire lines */}
        <canvas
        ref={canvasRef}
        style={{
            position: "absolute",
            top: 0, left: 0,
            width: "100%", height: "100%",
            pointerEvents: "none",
            zIndex: 10,
          }}
        />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, columnGap: 80, position: "relative", zIndex: 1, minWidth: 0 }}>

          {/* LEFT — signals */}
          <div style={{ minWidth: 0 }}>
            <ColLabel text="// PROSPECT SIGNAL" />
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {signals.map((sig, i) => (
                <LeftNode
                  key={i}
                  ref={(el) => { leftRefs.current[i] = el; }}
                  text={sig}
                  isActive={leftSelected === i}
                  isMatched={matches.has(i)}
                  isWrong={wrongPair?.[0] === i}
                  onClick={() => handleLeftClick(i)}
                />
              ))}
            </div>
          </div>

          {/* RIGHT — meanings */}
          <div style={{ minWidth: 0 }}>
            <ColLabel text="// WHAT IT MEANS" />
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {meanings.map((meaning, j) => (
                <RightNode
                  key={j}
                  ref={(el) => { rightRefs.current[j] = el; }}
                  text={meaning}
                  isMatched={[...matches.values()].includes(j)}
                  isWrong={wrongPair?.[1] === j}
                  onClick={() => handleRightClick(j)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* all matched confirmation */}
        {allMatched && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              marginTop: 16,
              padding: "10px 14px",
              background: "color-mix(in oklab, var(--blue) 10%, var(--s1))",
              border: "1px solid var(--line2)",
              borderLeft: "3px solid var(--blue)",
              borderRadius: 8,
              fontFamily: fontApp,
              fontSize: "0.76rem",
              color: "hsl(var(--foreground))",
              letterSpacing: "0.06em",
            }}
          >
            ✓ ALL PAIRS MATCHED — you can continue
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

// ── .wire-col-label ──────────────────────────────────────────────────────────

function ColLabel({ text }: { text: string }) {
  return (
    <div style={{
      fontFamily: fontApp,
      fontSize: "0.65rem",
      textTransform: "uppercase",
      letterSpacing: "0.15em",
      color: "hsl(var(--muted-foreground))",
      marginBottom: 10,
      textAlign: "center",
    }}>
      {text}
    </div>
  );
}

// ── Left node  ·  .wire-node.left-node ──────────────────────────────────────

const LeftNode = forwardRef<
  HTMLDivElement,
  { text: string; isActive: boolean; isMatched: boolean; isWrong?: boolean; onClick: () => void; }
>(function LeftNode({ text, isActive, isMatched, isWrong, onClick }, ref) {

  const bg          = isWrong
    ? "var(--rt)"
    : isMatched
      ? "var(--gt)"
      : isActive
        ? "color-mix(in oklab, var(--blue) 12%, var(--s1))"
        : "hsl(var(--muted) / 0.5)";
  const borderColor = isWrong
    ? "color-mix(in oklab, var(--r) 40%, var(--line2))"
    : isMatched
      ? "var(--gb)"
      : isActive
        ? "var(--blue)"
        : "var(--line2)";
  const color       = isMatched || isActive || isWrong ? "hsl(var(--foreground))" : "hsl(var(--muted-foreground))";
  const dotBg       = isWrong ? "var(--r)" : isMatched ? "var(--g)" : isActive ? "var(--blue)" : "hsl(var(--muted))";
  const dotBorder   = isWrong ? "var(--r)" : isMatched ? "var(--g)" : isActive ? "var(--blue)" : "var(--line2)";
  const dotGlow     = isWrong
    ? "0 0 8px color-mix(in oklab, var(--r) 50%, transparent)"
    : isMatched
      ? "0 0 8px color-mix(in oklab, var(--g) 50%, transparent)"
      : isActive
        ? "0 0 8px color-mix(in oklab, var(--blue) 50%, transparent)"
        : "none";

  return (
    <motion.div
      ref={ref}
      onClick={isMatched ? undefined : onClick}
      animate={isWrong ? { x: [0, -5, 5, -5, 5, 0] } : { x: 0 }}
      transition={isWrong ? { duration: 0.3 } : undefined}
      style={{
        background: bg,
        border: `1px solid ${borderColor}`,
        padding: "16px 26px 16px 18px",
        fontSize: "0.95rem",
        lineHeight: 1.5,
        fontWeight: 500,
        color,
        position: "relative",
        cursor: isMatched ? "default" : "pointer",
        borderRadius: 10,
        transition: "border-color 0.2s, background 0.2s, color 0.2s",
        pointerEvents: isMatched ? "none" : "auto",
        width: "100%",
        overflowWrap: "break-word",
      }}
      onMouseEnter={(e) => {
        if (isMatched || isActive) return;
        Object.assign((e.currentTarget as HTMLElement).style, {
          borderColor: "var(--blue)",
          color: "hsl(var(--foreground))",
          background: "hsl(var(--muted) / 0.8)",
        });
      }}
      onMouseLeave={(e) => {
        if (isMatched || isActive) return;
        Object.assign((e.currentTarget as HTMLElement).style, {
          borderColor: "var(--line2)",
          color: "hsl(var(--muted-foreground))",
          background: "hsl(var(--muted))",
        });
      }}
    >
      {text}
      <span aria-hidden style={{
        position: "absolute",
        right: -8, top: "50%",
        transform: "translateY(-50%)",
        width: 14, height: 14,
        background: dotBg,
        border: `2px solid ${dotBorder}`,
        boxShadow: dotGlow,
        borderRadius: "50%",
        transition: "all 0.2s",
        zIndex: 2,
        display: "block",
      }} />
    </motion.div>
  );
});

// ── Right node ────────────────────────────────────

const RightNode = forwardRef<
  HTMLDivElement,
  { text: string; isMatched: boolean; isWrong?: boolean; onClick: () => void; }
>(function RightNode({ text, isMatched, isWrong, onClick }, ref) {

  const bg          = isWrong
    ? "var(--rt)"
    : isMatched
      ? "var(--gt)"
      : "hsl(var(--muted) / 0.5)";
  const borderColor = isWrong
    ? "color-mix(in oklab, var(--r) 40%, var(--line2))"
    : isMatched
      ? "var(--gb)"
      : "var(--line2)";
  const color       = isMatched || isWrong ? "hsl(var(--foreground))" : "hsl(var(--muted-foreground))";
  const dotBg       = isWrong ? "var(--r)" : isMatched ? "var(--g)" : "hsl(var(--muted))";
  const dotBorder   = isWrong ? "var(--r)" : isMatched ? "var(--g)" : "var(--line2)";
  const dotGlow     = isWrong
    ? "0 0 8px color-mix(in oklab, var(--r) 50%, transparent)"
    : isMatched
      ? "0 0 8px color-mix(in oklab, var(--g) 50%, transparent)"
      : "none";

  return (
    <motion.div
      ref={ref}
      onClick={isMatched ? undefined : onClick}
      animate={isWrong ? { x: [0, 5, -5, 5, -5, 0] } : { x: 0 }}
      transition={isWrong ? { duration: 0.3 } : undefined}
      style={{
        background: bg,
        border: `1px solid ${borderColor}`,
        padding: "16px 18px 16px 26px",
        fontSize: "0.95rem",
        lineHeight: 1.5,
        fontWeight: 500,
        color,
        position: "relative",
        cursor: isMatched ? "default" : "pointer",
        borderRadius: 10,
        transition: "border-color 0.2s, background 0.2s, color 0.2s",
        pointerEvents: isMatched ? "none" : "auto",
        width: "100%",
        overflowWrap: "break-word",
      }}
      onMouseEnter={(e) => {
        if (isMatched) return;
        Object.assign((e.currentTarget as HTMLElement).style, {
          borderColor: "var(--blue)",
          color: "hsl(var(--foreground))",
          background: "hsl(var(--muted) / 0.8)",
        });
      }}
      onMouseLeave={(e) => {
        if (isMatched) return;
        Object.assign((e.currentTarget as HTMLElement).style, {
          borderColor: "var(--line2)",
          color: "hsl(var(--muted-foreground))",
          background: "hsl(var(--muted))",
        });
      }}
    >
      <span aria-hidden style={{
        position: "absolute",
        left: -8, top: "50%",
        transform: "translateY(-50%)",
        width: 14, height: 14,
        background: dotBg,
        border: `2px solid ${dotBorder}`,
        boxShadow: dotGlow,
        borderRadius: "50%",
        transition: "all 0.2s",
        zIndex: 2,
        display: "block",
      }} />
      {text}
    </motion.div>
  );
});