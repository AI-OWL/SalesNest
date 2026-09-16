"use client";

import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, Crosshair, Linkedin } from "lucide-react";
import type { LinkedInAutopsyScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

const SIGNAL_THEME = {
  color: "var(--g)",
  border: "var(--gb)",
  bg: "var(--gt)",
  glow: "0 0 18px color-mix(in oklab, var(--g) 22%, transparent)",
} as const;

const WRONG_THEME = {
  color: "var(--r)",
  border: "color-mix(in oklab, var(--r) 36%, var(--line2))",
  bg: "var(--rt)",
  glow: "0 0 14px color-mix(in oklab, var(--r) 18%, transparent)",
} as const;

export interface LinkedInAutopsyProps {
  screen: LinkedInAutopsyScreen;
  onComplete: () => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  variant?: "learner" | "admin";
}

type ViewPhase = "brief" | "live";
type TaggableItem = { sectionTitle?: string; line: string; globalIndex: number };

function buildTaggableItems(
  profileSections: { title?: string; content: string }[]
): TaggableItem[] {
  const items: TaggableItem[] = [];
  let globalIndex = 0;
  for (const s of profileSections) {
    const lines = s.content
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      items.push({ sectionTitle: s.title, line, globalIndex: globalIndex++ });
    }
  }
  return items;
}

function SignalTracker({ found, total }: { found: number; total: number }) {
  const pct = total > 0 ? (found / total) * 100 : 0;
  const done = found === total && total > 0;

  return (
    <motion.div
      layout
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "10px 16px",
        borderRadius: 12,
        background: done ? SIGNAL_THEME.bg : "var(--s2)",
        border: done ? `1px solid ${SIGNAL_THEME.border}` : "1px solid var(--line2)",
        marginBottom: 14,
        transition: "background 0.3s, border 0.3s",
      }}
    >
      <Crosshair size={16} style={{ color: SIGNAL_THEME.color, flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: fontApp,
            fontSize: "0.7rem",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: done ? SIGNAL_THEME.color : "hsl(var(--muted-foreground))",
            marginBottom: 5,
          }}
        >
          <span>ICP signals found</span>
          <span>{found} / {total}</span>
        </div>
        <div
          style={{
            height: 5,
            borderRadius: 99,
            background: "var(--line2)",
            overflow: "hidden",
          }}
        >
          <motion.div
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 140, damping: 20 }}
            style={{
              height: "100%",
              borderRadius: 99,
              background: SIGNAL_THEME.color,
              boxShadow: "0 0 8px color-mix(in oklab, var(--blue) 55%, transparent)",
            }}
          />
        </div>
      </div>
      <AnimatePresence>
        {done && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
          >
            <CheckCircle2 size={20} style={{ color: SIGNAL_THEME.color }} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function SignalRow({
  item,
  isSelected,
  isWrong,
  onClick,
}: {
  item: TaggableItem;
  isSelected: boolean;
  isWrong: boolean;
  onClick: () => void;
}) {
  const [hover, setHover] = useState(false);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      onHoverStart={() => setHover(true)}
      onHoverEnd={() => setHover(false)}
      animate={
        isWrong
          ? { x: [0, -8, 8, -6, 6, -3, 3, 0], transition: { duration: 0.42 } }
          : isSelected
          ? { scale: [1, 1.015, 1], transition: { duration: 0.28 } }
          : {}
      }
      style={{
        width: "100%",
        textAlign: "left",
        padding: "13px 14px",
        marginBottom: 8,
        borderRadius: 12,
        border: isWrong
          ? `1.5px solid ${WRONG_THEME.border}`
          : isSelected
          ? `1.5px solid ${SIGNAL_THEME.border}`
          : hover
          ? `1.5px solid color-mix(in oklab, var(--blue) 45%, transparent)`
          : "1px solid var(--line2)",
        background: isWrong
          ? WRONG_THEME.bg
          : isSelected
          ? SIGNAL_THEME.bg
          : hover
          ? "color-mix(in oklab, var(--blue) 5%, var(--s1))"
          : "var(--s1)",
        cursor: isSelected ? "default" : "pointer",
        outline: "none",
        display: "flex",
        alignItems: "center",
        gap: 12,
        boxShadow: isSelected ? SIGNAL_THEME.glow : isWrong ? WRONG_THEME.glow : "none",
        transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s",
      }}
    >
      <div
        style={{
          width: 3,
          alignSelf: "stretch",
          borderRadius: 99,
          background: isWrong
            ? WRONG_THEME.color
            : isSelected
            ? SIGNAL_THEME.color
            : hover
            ? "color-mix(in oklab, var(--blue) 55%, transparent)"
            : "transparent",
          flexShrink: 0,
          minHeight: 18,
        }}
      />
      <span
        style={{
          flex: 1,
          fontFamily: fontApp,
          fontSize: "0.9rem",
          lineHeight: 1.55,
          color: "hsl(var(--foreground)/0.92)",
          fontWeight: isSelected ? 600 : 400,
        }}
      >
        {item.line}
      </span>

      <AnimatePresence mode="wait">
        {isSelected && (
          <motion.span
            key="selected"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ type: "spring", stiffness: 280, damping: 18 }}
            style={{
              flexShrink: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "4px 10px",
              borderRadius: 99,
              background: SIGNAL_THEME.bg,
              border: `1px solid ${SIGNAL_THEME.border}`,
              fontFamily: fontApp,
              fontSize: "0.68rem",
              fontWeight: 700,
              color: SIGNAL_THEME.color,
              letterSpacing: "0.04em",
              whiteSpace: "nowrap",
            }}
          >
            <CheckCircle2 size={11} />
            ICP signal
          </motion.span>
        )}
        {isWrong && (
          <motion.span
            key="wrong"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            style={{
              flexShrink: 0,
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "4px 10px",
              borderRadius: 99,
              background: WRONG_THEME.bg,
              border: `1px solid ${WRONG_THEME.border}`,
              fontFamily: fontApp,
              fontSize: "0.68rem",
              fontWeight: 700,
              color: WRONG_THEME.color,
              letterSpacing: "0.04em",
              whiteSpace: "nowrap",
            }}
          >
            <XCircle size={11} />
            Not a signal
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function LinkedInAutopsy({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  variant = "learner",
}: LinkedInAutopsyProps) {
  const {
    profileSections: rawProfileSections,
    signalIndices: rawSignalIndices,
    instruction,
    profileName,
    profileHeadline,
  } = screen.payload ?? {};

  const profileSections = useMemo(
    () =>
      Array.isArray(rawProfileSections) && rawProfileSections.length > 0
        ? (rawProfileSections as { title?: string; content: string }[])
        : [],
    [rawProfileSections]
  );
  const signalIndices = useMemo(
    () =>
      Array.isArray(rawSignalIndices) && rawSignalIndices.length > 0
        ? (rawSignalIndices as number[])
        : [],
    [rawSignalIndices]
  );

  const items = useMemo(() => buildTaggableItems(profileSections), [profileSections]);
  const signalSet = useMemo(() => new Set(signalIndices), [signalIndices]);
  const totalSignals = signalIndices.length;

  const [viewPhase, setViewPhase] = useState<ViewPhase>(variant === "admin" ? "live" : "brief");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);
  const [wrongHint, setWrongHint] = useState(false);

  const allSignalsFound =
    totalSignals > 0 &&
    selected.size === totalSignals &&
    [...selected].every((i) => signalSet.has(i));

  useEffect(() => {
    if (viewPhase === "live" && allSignalsFound) {
      const t = setTimeout(() => onComplete(), 800);
      return () => clearTimeout(t);
    }
  }, [viewPhase, allSignalsFound, onComplete]);

  function startReview() {
    setViewPhase("live");
    setSelected(new Set());
    setWrongIndex(null);
    setWrongHint(false);
  }

  function handleClick(globalIndex: number) {
    if (selected.has(globalIndex)) return;
    if (signalSet.has(globalIndex)) {
      setSelected((prev) => new Set(prev).add(globalIndex));
      onCorrect?.();
    } else {
      setWrongIndex(globalIndex);
      setWrongHint(true);
      onWrong?.();
      setTimeout(() => setWrongIndex(null), 700);
      setTimeout(() => setWrongHint(false), 2200);
    }
  }

  const howItWorks = [
    {
      title: "Review the profile",
      detail: "Read each section of the LinkedIn profile carefully.",
    },
    {
      title: "Mark ICP signals",
      detail: "Tap lines that reveal fit — pain, urgency, or buying context.",
    },
    {
      title: "Find them all",
      detail: "Highlight every signal to complete the exercise.",
    },
  ];

  const initial = profileName ? profileName.trim().charAt(0).toUpperCase() : "?";

  if (profileSections.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: fontApp, color: "hsl(var(--muted-foreground))" }}>No profile configured.</p>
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
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 18 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "var(--bt)",
                border: "1px solid var(--bb)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Linkedin size={20} style={{ color: "var(--blue)" }} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p
                style={{
                  margin: "0 0 6px",
                  fontFamily: fontApp,
                  fontSize: "0.58rem",
                  fontWeight: 800,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "var(--blue)",
                }}
              >
                Profile analysis
              </p>
              <h2
                style={{
                  margin: 0,
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1.35rem",
                  lineHeight: 1.25,
                  color: "hsl(var(--foreground))",
                }}
              >
                ICP Signal Finder
              </h2>
            </div>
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
                fontFamily: fontApp,
                fontSize: "0.94rem",
                fontWeight: 600,
                color: "hsl(var(--foreground))",
                lineHeight: 1.55,
              }}
            >
              {instruction ??
                "Review this LinkedIn profile and identify lines that reveal ICP fit."}
            </p>
            <p
              style={{
                margin: 0,
                fontFamily: fontApp,
                fontSize: "0.86rem",
                color: "hsl(var(--muted-foreground))",
                lineHeight: 1.6,
              }}
            >
              Look for pain, urgency, role context, or buying signals — not generic filler.
            </p>
          </div>

          {(profileName || profileHeadline) && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: 12,
                background: "var(--s2)",
                border: "1px solid var(--line2)",
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  background: SIGNAL_THEME.bg,
                  border: `1px solid ${SIGNAL_THEME.border}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1rem",
                  color: SIGNAL_THEME.color,
                  flexShrink: 0,
                }}
              >
                {initial}
              </div>
              <div style={{ minWidth: 0 }}>
                {profileName && (
                  <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.9rem", color: "hsl(var(--foreground))" }}>
                    {profileName}
                  </div>
                )}
                {profileHeadline && (
                  <div style={{ fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", marginTop: 2 }}>
                    {profileHeadline}
                  </div>
                )}
              </div>
            </div>
          )}

          <div
            style={{
              fontFamily: fontApp,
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
                    background: "var(--bt)",
                    border: "1px solid var(--bb)",
                    color: "var(--blue)",
                    fontFamily: fontApp,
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
                      fontFamily: fontApp,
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
                      fontFamily: fontApp,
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
          onClick={startReview}
          style={{
            width: "100%",
            padding: "16px",
            borderRadius: 12,
            border: "none",
            cursor: "pointer",
            fontFamily: fontApp,
            fontWeight: 700,
            fontSize: "0.9rem",
            background: "var(--blue)",
            color: "white",
            boxShadow: "0 10px 32px color-mix(in oklab, var(--blue) 35%, transparent)",
          }}
        >
          Open profile
        </motion.button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "24px 20px 100px",
        width: "100%",
      }}
    >
      <div style={{ width: "100%", maxWidth: 580 }}>
        <AnimatePresence>
          {wrongHint && !allSignalsFound && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                background: WRONG_THEME.bg,
                border: `1px solid ${WRONG_THEME.border}`,
                fontFamily: fontApp,
                fontSize: "0.82rem",
                fontWeight: 600,
                color: WRONG_THEME.color,
                textAlign: "center",
                marginBottom: 12,
              }}
            >
              Not a signal — keep reviewing the profile.
            </motion.div>
          )}
        </AnimatePresence>

        <SignalTracker found={selected.size} total={totalSignals} />

        <div
          style={{
            background: "var(--s1)",
            borderRadius: 16,
            overflow: "hidden",
            boxShadow: "0 12px 40px hsl(var(--foreground)/0.08)",
          }}
        >
          <div style={{ padding: "20px 24px 22px" }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: "50%",
                background: SIGNAL_THEME.bg,
                border: `3px solid var(--s1)`,
                outline: `2px solid ${SIGNAL_THEME.border}`,
                marginBottom: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: fontApp,
                fontWeight: 800,
                fontSize: "1.6rem",
                color: SIGNAL_THEME.color,
                boxShadow: "0 8px 24px hsl(var(--foreground)/0.1)",
              }}
            >
              {initial}
            </div>

            {profileName && (
              <div
                style={{
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1.3rem",
                  letterSpacing: "-0.02em",
                  color: "hsl(var(--foreground))",
                  lineHeight: 1.2,
                }}
              >
                {profileName}
              </div>
            )}
            {profileHeadline && (
              <div
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.88rem",
                  color: "hsl(var(--muted-foreground))",
                  marginTop: 4,
                  lineHeight: 1.45,
                }}
              >
                {profileHeadline}
              </div>
            )}
          </div>

          <div style={{ height: 1, background: "var(--line2)", margin: "0 24px" }} />

          <div style={{ padding: "16px 18px 24px" }}>
            {items.map((item, i) => {
              const isSelected = selected.has(item.globalIndex);
              const isWrong = wrongIndex === item.globalIndex;
              const prev = items[i - 1];
              const showSectionTitle = !prev || prev.sectionTitle !== item.sectionTitle;

              return (
                <div key={item.globalIndex}>
                  {showSectionTitle && item.sectionTitle && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        marginTop: i > 0 ? 22 : 6,
                        marginBottom: 10,
                      }}
                    >
                      <div
                        style={{
                          width: 3,
                          height: 14,
                          borderRadius: 2,
                          background: SIGNAL_THEME.color,
                        }}
                      />
                      <span
                        style={{
                          fontFamily: fontApp,
                          fontWeight: 700,
                          fontSize: "0.65rem",
                          letterSpacing: "0.12em",
                          color: "hsl(var(--muted-foreground))",
                          textTransform: "uppercase",
                        }}
                      >
                        {item.sectionTitle}
                      </span>
                      <div style={{ flex: 1, height: 1, background: "var(--line2)" }} />
                    </div>
                  )}
                  <SignalRow
                    item={item}
                    isSelected={isSelected}
                    isWrong={isWrong}
                    onClick={() => handleClick(item.globalIndex)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
