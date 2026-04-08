"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import type { IntroScreen } from "../screenFlowTypes";

export interface IntroCardProps {
  screen: IntroScreen;
  onComplete: () => void;
  /** Called when user clicks Enter Building — use to advance to first block. */
  onEnterBuilding?: () => void;
  /** When true (default), show the module label pill (e.g. INTRO). Admin preview can hide it. */
  showModuleLabelBadge?: boolean;
  /** Admin module editor: single-column, calmer spacing (less “split screen” noise). */
  adminPreview?: boolean;
}

/**
 * IntroCard — "Enter the Building" module intro. Uses global design tokens.
 */
type ObjectiveItem = { num: string; text: string; tag: string };

export function IntroCard({
  screen,
  onComplete,
  onEnterBuilding,
  showModuleLabelBadge = true,
  adminPreview = false,
}: IntroCardProps) {
  const p = screen.payload;
  const moduleLabel = p.moduleLabel ?? p.subtitle ?? "";
  const title = p.title ?? "";
  const titleAccent = p.titleAccent ?? "";
  const subtitle = p.subtitle ?? "";
  const floorLabel = p.floorLabel ?? "Mission Briefing";
  const missionTitle = p.missionTitle ?? p.title ?? "What you'll learn";
  const objectives: ObjectiveItem[] = p.objectives ?? (p.whatYoullDo?.map((text, i) => ({ num: String(i + 1), text, tag: "" })) ?? []);
  const reward = p.reward ?? { icon: "🎯", label: "Reward", text: "Complete to unlock next module" };
  const accentColor = p.accentColor ?? "red";
  const buildingSvg = p.buildingSvg;

  const isRed = (accentColor ?? "red") !== "cyan";

  useEffect(() => {
    onComplete();
  }, [onComplete]);

  const accent = isRed ? "hsl(var(--destructive))" : "hsl(var(--hatch-flow-accent))";
  const accentGlow = isRed ? "hsl(var(--destructive) / 0.4)" : "hsl(var(--hatch-flow-accent) / 0.4)";
  const accentBg = isRed ? "hsl(var(--destructive) / 0.1)" : "hsl(var(--hatch-flow-accent) / 0.08)";
  const accentBorder = isRed ? "hsl(var(--destructive) / 0.3)" : "hsl(var(--hatch-flow-accent) / 0.3)";
  const rewardBg = isRed ? "hsl(var(--destructive) / 0.07)" : "hsl(var(--hatch-flow-accent) / 0.06)";
  const rewardBorder = isRed ? "hsl(var(--destructive) / 0.2)" : "hsl(var(--hatch-flow-accent) / 0.2)";
  const fontApp = "var(--font-app)";

  if (adminPreview) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.34, 1.1, 0.64, 1] }}
        className="w-full"
        style={{ fontFamily: fontApp }}
      >
        <div
          className="rounded-xl border border-border/40 bg-gradient-to-b from-muted/25 to-card px-6 py-7 sm:px-8 sm:py-8"
          style={{ maxWidth: "100%" }}
        >
          <div className="mx-auto flex max-w-xl flex-col items-center text-center">
            <div className="mb-4 flex justify-center opacity-90">
              {buildingSvg ?? <DefaultBuildingIcon accent={accent} />}
            </div>
            <h1
              className="text-balance font-black uppercase leading-[0.95] tracking-tight text-foreground"
              style={{
                fontFamily: "var(--font-app)",
                fontSize: "clamp(1.35rem, 3.5vw, 1.85rem)",
                marginBottom: 6,
              }}
            >
              {title}
              <em className="not-italic" style={{ color: accent, display: "block" }}>
                {titleAccent}
              </em>
            </h1>
            {subtitle ? (
              <p className="mb-6 max-w-md text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
            ) : null}
            <div className="mb-6 w-full max-w-md rounded-lg border border-border/35 bg-background/60 px-4 py-3 text-left">
              <p
                className="mb-3 text-[0.62rem] font-bold uppercase tracking-[0.18em] text-muted-foreground"
                style={{ fontFamily: fontApp }}
              >
                {floorLabel}
              </p>
              <p
                className="mb-4 text-sm font-bold uppercase tracking-wide text-foreground"
                style={{ fontFamily: "var(--font-app)" }}
              >
                {missionTitle}
              </p>
              <div className="flex flex-col gap-2">
                {objectives.map((obj: ObjectiveItem) => (
                  <ObjectiveRow key={obj.num} num={obj.num} text={obj.text} tag={obj.tag} compact />
                ))}
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground/80">Preview — learners see the full two-column layout in the course.</p>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: [0.34, 1.1, 0.64, 1] }}
      style={{
        flex: 1,
        minHeight: 0,
        width: "100%",
        height: "100%",
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gridTemplateRows: "1fr",
        position: "relative",
        overflow: "hidden",
      }}
      className="max-sm:!grid-cols-1 max-sm:!grid-rows-[auto_1fr]"
    >

      {/* Left panel — building + entry CTA (fills grid cell) */}
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "32px 40px 32px",
          background: "hsl(var(--muted) / 0.3)",
          borderRight: "1px solid hsl(var(--border))",
          overflow: "hidden",
          minHeight: 0,
          minWidth: 0,
        }}
      >
        {/* Atmospheric ground glow */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            bottom: -60,
            left: "50%",
            transform: "translateX(-50%)",
            width: 360,
            height: 200,
            borderRadius: "50%",
            background: `radial-gradient(ellipse, ${accentGlow} 0%, transparent 65%)`,
            pointerEvents: "none",
          }}
        />

        {/* Module label pill removed for both admin and learner views to reduce visual noise */}

        {/* Building — custom SVG from payload or default icon */}
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.34, 1.1, 0.64, 1] }}
          style={{
            position: "relative",
            zIndex: 2,
            marginBottom: 18,
            width: 160,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {buildingSvg ?? <DefaultBuildingIcon accent={accent} />}
        </motion.div>

        {/* Entry title */}
        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.34, 1.1, 0.64, 1] }}
          style={{
            position: "relative",
            zIndex: 2,
            fontFamily: "var(--font-app)",
            fontWeight: 900,
            fontSize: "clamp(2.2rem, 5vw, 3.2rem)",
            textTransform: "uppercase",
            letterSpacing: "-0.01em",
            lineHeight: 0.88,
            textAlign: "center",
            color: "hsl(var(--foreground))",
            marginBottom: 8,
          }}
        >
          {title}
          <em
            style={{
              fontStyle: "normal",
              color: accent,
              display: "block",
            }}
          >
            {titleAccent}
          </em>
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          style={{
            position: "relative",
            zIndex: 2,
            fontSize: "0.84rem",
            color: "hsl(var(--muted-foreground))",
            lineHeight: 1.65,
            textAlign: "center",
            maxWidth: 260,
          }}
        >
          {subtitle}
        </motion.p>

        {/* Enter Building button — .bi-enter-btn */}
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          whileHover={{ y: -2, boxShadow: `0 0 50px ${accentGlow}` }}
          onClick={() => {
            p.onEnter?.();
            onEnterBuilding?.();
          }}
          style={{
            position: "relative",
            zIndex: 2,
            marginTop: 14,
            fontFamily: "var(--font-app)",
            fontWeight: 900,
            fontSize: "1.05rem",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            background: accent,
            color: isRed ? "hsl(var(--destructive-foreground))" : "hsl(var(--hatch-flow-accent-foreground))",
            border: "none",
            padding: "13px 36px",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            clipPath:
              "polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)",
            boxShadow: `0 0 30px ${accentGlow}`,
            transition: "all 0.15s",
          }}
        >
          ▶ Enter Building
        </motion.button>
      </div>

      {/* Right panel — mission briefing; reward pinned to bottom (fills grid cell) */}
      <div
        style={{
          padding: "48px 36px",
          display: "flex",
          flexDirection: "column",
          gap: 20,
          background: "hsl(var(--card))",
          minHeight: 0,
          minWidth: 0,
          overflowY: "auto",
          overflowX: "hidden",
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          style={{
            fontFamily: fontApp,
            fontSize: "0.62rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "hsl(var(--muted-foreground))",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span style={{ color: "hsl(var(--destructive))", opacity: 0.6 }}>●</span>
          {floorLabel}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          style={{
            fontFamily: "var(--font-app)",
            fontWeight: 900,
            fontSize: "1.5rem",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            color: "hsl(var(--foreground))",
          }}
        >
          {missionTitle}
        </motion.div>

        {/* Objectives  ·  .bi-objectives */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
        >
          {objectives.map((obj: ObjectiveItem) => (
            <ObjectiveRow
              key={obj.num}
              num={obj.num}
              text={obj.text}
              tag={obj.tag}
            />
          ))}
        </motion.div>

        {/* Reward strip  ·  .bi-reward — marginTop auto removes gap below */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 14px",
            background: rewardBg,
            border: `1px solid ${rewardBorder}`,
            borderLeft: `3px solid ${accent}`,
            marginTop: "auto",
          }}
        >
          <span style={{ fontSize: "1.5rem", flexShrink: 0 }}>
            {reward.icon}
          </span>
          <div>
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.6rem",
                color: accent,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                marginBottom: 2,
              }}
            >
              {reward.label}
            </div>
            <div
              style={{
                fontFamily: "var(--font-app)",
                fontWeight: 700,
                fontSize: "0.95rem",
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: "hsl(var(--foreground) / 0.9)",
              }}
            >
              {reward.text}
            </div>
          </div>
        </motion.div>
      </div>

    </motion.div>
  );
}

// ── Objective row  ·  .bi-obj ────────────────────────────────────────────────

interface ObjectiveRowProps {
  num: string;   // "01"
  text: string;
  tag: string;   // "READ + QUIZ"
  /** Admin preview: tighter rows */
  compact?: boolean;
}


/** Default building icon — clear office/tower silhouette so it reads as "building" above Enter Building. */
function DefaultBuildingIcon({ accent }: { accent: string }) {
  return (
    <svg
      width="100"
      height="110"
      viewBox="0 0 100 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      style={{ maxWidth: "100%", height: "auto" }}
    >
      {/* Main tower: rectangular high-rise with flat roof */}
      <rect x="28" y="18" width="44" height="92" rx="2" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="2" />
      {/* Roof / top cap */}
      <rect x="26" y="14" width="48" height="6" rx="1" fill={accent} fillOpacity="0.5" stroke={accent} strokeWidth="1.5" />
      {/* Ground / base */}
      <rect x="24" y="106" width="52" height="4" rx="1" fill={accent} fillOpacity="0.4" />
      {/* Door at bottom center */}
      <rect x="42" y="78" width="16" height="28" rx="2" fill={accent} fillOpacity="0.6" />
      {/* Window grid: 2 columns, 4 rows — inside tower */}
      {[32, 54].map((x) =>
        [24, 38, 52, 66].map((y) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="12" height="10" rx="1" fill={accent} fillOpacity="0.45" />
        ))
      )}
    </svg>
  );
}

function ObjectiveRow({ num, text, tag, compact }: ObjectiveRowProps) {
  const bar = compact ? 2 : 3;
  const pad = compact ? "8px 10px" : "11px 14px";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: compact ? "22px 1fr" : "28px 1fr",
        gap: compact ? 8 : 10,
        alignItems: "start",
        padding: pad,
        borderRadius: 8,
        background: "hsl(var(--muted) / 0.65)",
        border: "1px solid hsl(var(--border) / 0.5)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: bar,
          background: "hsl(var(--hatch-flow-accent))",
          borderRadius: "2px 0 0 2px",
        }}
      />

      <span
        style={{
          fontFamily: "var(--font-app)",
          fontSize: compact ? "0.68rem" : "0.75rem",
          color: "hsl(var(--hatch-flow-accent))",
          fontWeight: 700,
          paddingTop: 2,
        }}
      >
        {num}
      </span>

      <div>
        <div
          style={{
            fontSize: compact ? "0.8rem" : "0.85rem",
            lineHeight: 1.5,
            color: "hsl(var(--foreground))",
          }}
        >
          {text}
        </div>
        {tag ? (
          <span
            style={{
              marginTop: 4,
              display: "inline-block",
              fontFamily: "var(--font-app)",
              fontSize: "0.56rem",
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              padding: "2px 7px",
              borderRadius: 6,
              border: "1px solid hsl(var(--hatch-flow-accent) / 0.3)",
              color: "hsl(var(--hatch-flow-accent))",
              background: "hsl(var(--hatch-flow-accent) / 0.08)",
            }}
          >
            {tag}
          </span>
        ) : null}
      </div>
    </div>
  );
}