"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { CompleteScreen as CompleteScreenType } from "../screenFlowTypes";

export interface CompleteScreenProps {
  screen: CompleteScreenType;
  onContinue?: () => void;
}

const CONFETTI_COLORS = [
  "hsl(var(--destructive))",
  "hsl(var(--hatch-flow-accent))",
  "hsl(var(--hatch-flow-highlight))",
  "hsl(var(--hatch-flow-accent-foreground))",
];

function ConfettiBurst() {
  const [reduceMotion] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const particles = useMemo(() => {
    if (reduceMotion) return [];
    return Array.from({ length: 14 }, (_, i) => ({
      id: i,
      angle: (i / 14) * 360 + Math.random() * 40,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 6 + Math.random() * 6,
      delay: Math.random() * 0.1,
    }));
  }, [reduceMotion]);

  if (particles.length === 0) return null;

  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      <AnimatePresence>
        {particles.map((p) => (
          <motion.div
            key={p.id}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{
              x: Math.cos((p.angle * Math.PI) / 180) * 180,
              y: Math.sin((p.angle * Math.PI) / 180) * 180,
              opacity: 0,
              scale: 0.3,
            }}
            transition={{ duration: 0.8, delay: p.delay, ease: "easeOut" }}
            style={{
              position: "absolute",
              left: "50%",
              top: "40%",
              width: p.size,
              height: p.size,
              borderRadius: p.size > 8 ? 2 : "50%",
              background: p.color,
            }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

/**
 * CompleteScreen — Module done celebration. Uses global design tokens.
 */
export function CompleteScreen({ screen, onContinue }: CompleteScreenProps) {
  const p = screen.payload ?? {};
  const badge = p.badge ?? "✓";
  const title = p.title ?? "Complete";
  const subtitle = p.subtitle ?? p.message ?? "You've completed this module.";
  const ctaLabel = p.ctaLabel ?? "Continue →";
  const accentColor = p.accentColor ?? "red";

  const isCyan = accentColor === "cyan";
  const isSuccess = accentColor === "green";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "60px 24px 100px",
        textAlign: "center",
        position: "relative",
      }}
    >
      <ConfettiBurst />

      <div
        aria-hidden
        style={{
          position: "absolute",
          width: 400,
          height: 400,
          borderRadius: "50%",
          background: isSuccess
            ? "radial-gradient(circle, hsl(var(--success) / 0.15) 0%, transparent 70%)"
            : isCyan
              ? "radial-gradient(circle, hsl(var(--hatch-flow-accent) / 0.12) 0%, transparent 70%)"
              : "radial-gradient(circle, hsl(var(--destructive) / 0.15) 0%, transparent 70%)",
          pointerEvents: "none",
        }}
      />

      <motion.div
        initial={{ scale: 0, rotate: -10 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 16, delay: 0.1 }}
        style={{
          position: "relative",
          width: 90,
          height: 90,
          borderRadius: 12,
          background: "hsl(var(--card))",
          border: "1px solid hsl(var(--border-strong))",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "3rem",
          marginBottom: 24,
          boxShadow: "var(--sf-card-shadow)",
        }}
      >
        {badge}
        <span
          aria-hidden
          style={{
            position: "absolute",
            inset: -10,
            borderRadius: 16,
            border: `1px solid ${isSuccess ? "hsl(var(--success) / 0.4)" : isCyan ? "hsl(var(--hatch-flow-accent) / 0.3)" : "hsl(var(--destructive) / 0.3)"}`,
            animation: "glow-pulse 2s ease infinite",
            pointerEvents: "none",
          }}
        />
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5, ease: [0.34, 1.1, 0.64, 1] }}
        style={{
          fontFamily: "var(--font-app)",
          fontWeight: 900,
          fontSize: "2.8rem",
          letterSpacing: "0.02em",
          textTransform: "uppercase",
          marginBottom: 10,
          color: "hsl(var(--foreground))",
          lineHeight: 1,
        }}
      >
        {title}
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
        style={{
          fontSize: "0.88rem",
          color: "hsl(var(--muted-foreground))",
          marginBottom: 32,
          maxWidth: 420,
          lineHeight: 1.7,
        }}
      >
        {subtitle}
      </motion.p>

      <motion.button
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.4 }}
        whileHover={{
          y: -2,
          boxShadow: isSuccess
            ? "0 0 24px hsl(var(--success) / 0.35)"
            : "0 0 24px hsl(var(--destructive) / 0.35)",
        }}
        onClick={onContinue}
        style={{
          fontFamily: "var(--font-app)",
          fontWeight: 800,
          fontSize: "1rem",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          background: isSuccess ? "hsl(var(--success))" : "hsl(var(--destructive))",
          color: isSuccess ? "hsl(var(--success-foreground))" : "hsl(var(--destructive-foreground))",
          border: "none",
          borderRadius: 10,
          padding: "13px 30px",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          boxShadow: isSuccess
            ? "0 4px 20px hsl(var(--success) / 0.25), inset 0 1px 0 hsl(var(--success-foreground) / 0.1)"
            : "0 4px 20px hsl(var(--destructive) / 0.25), inset 0 1px 0 hsl(var(--destructive-foreground) / 0.1)",
          transition: "all 0.15s",
          outline: "none",
        }}
      >
        {ctaLabel}
      </motion.button>

    </motion.div>
  );
}