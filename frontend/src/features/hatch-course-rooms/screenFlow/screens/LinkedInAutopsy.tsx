"use client";

import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, Crosshair } from "lucide-react";
import type { LinkedInAutopsyScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

export interface LinkedInAutopsyProps {
  screen: LinkedInAutopsyScreen;
  onComplete: () => void;
}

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

// ─── Signal progress tracker (sticky top bar) ─────────────────────────────────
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
        padding: "10px 18px",
        borderRadius: 14,
        background: done
          ? "hsl(var(--success) / 0.12)"
          : "hsl(var(--muted) / 0.35)",
        border: done
          ? "1px solid hsl(var(--success) / 0.4)"
          : "1px solid hsl(var(--border))",
        marginBottom: 16,
        boxShadow: done ? "0 0 20px hsl(var(--success) / 0.12)" : "none",
        transition: "background 0.3s, border 0.3s, box-shadow 0.3s",
      }}
    >
      <Crosshair
        size={16}
        style={{ color: done ? "hsl(var(--success))" : "hsl(var(--hatch-flow-accent))", flexShrink: 0 }}
      />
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
            color: done ? "hsl(var(--success))" : "hsl(var(--muted-foreground))",
            marginBottom: 5,
          }}
        >
          <span>ICP Signals</span>
          <span>{found} / {total}</span>
        </div>
        <div
          style={{
            height: 5,
            borderRadius: 99,
            background: "hsl(var(--muted) / 0.5)",
            overflow: "hidden",
          }}
        >
          <motion.div
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 140, damping: 20 }}
            style={{
              height: "100%",
              borderRadius: 99,
              background: done
                ? "hsl(var(--success))"
                : "hsl(var(--hatch-flow-accent))",
              boxShadow: done
                ? "0 0 10px hsl(var(--success) / 0.6)"
                : "0 0 8px hsl(var(--hatch-flow-accent) / 0.5)",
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
            <CheckCircle2 size={20} style={{ color: "hsl(var(--success))" }} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Signal row ───────────────────────────────────────────────────────────────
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
        padding: "14px 16px",
        marginBottom: 8,
        borderRadius: 12,
        border: isWrong
          ? "1.5px solid hsl(var(--destructive) / 0.5)"
          : isSelected
          ? "1.5px solid hsl(var(--success) / 0.55)"
          : hover
          ? "1.5px solid hsl(var(--hatch-flow-accent) / 0.45)"
          : "1.5px solid hsl(var(--border))",
        background: isWrong
          ? "hsl(var(--destructive) / 0.07)"
          : isSelected
          ? "hsl(var(--success) / 0.09)"
          : hover
          ? "hsl(var(--hatch-flow-accent) / 0.05)"
          : "hsl(var(--card))",
        cursor: isSelected ? "default" : "pointer",
        outline: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        boxShadow: isSelected
          ? "0 0 18px hsl(var(--success) / 0.12), 0 2px 8px hsl(var(--foreground) / 0.04)"
          : isWrong
          ? "0 0 14px hsl(var(--destructive) / 0.1)"
          : hover
          ? "0 2px 12px hsl(var(--hatch-flow-accent) / 0.1)"
          : "0 1px 3px hsl(var(--foreground) / 0.04)",
        transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s",
      }}
    >
      {/* Left accent bar */}
      <div
        style={{
          width: 3,
          alignSelf: "stretch",
          borderRadius: 99,
          background: isWrong
            ? "hsl(var(--destructive) / 0.7)"
            : isSelected
            ? "hsl(var(--success))"
            : hover
            ? "hsl(var(--hatch-flow-accent) / 0.5)"
            : "transparent",
          flexShrink: 0,
          transition: "background 0.15s",
          minHeight: 18,
        }}
      />
      <span
        style={{
          flex: 1,
          fontFamily: fontApp,
          fontSize: "0.92rem",
          lineHeight: 1.55,
          color: isSelected
            ? "hsl(var(--foreground))"
            : "hsl(var(--foreground) / 0.88)",
          fontWeight: isSelected ? 600 : 400,
        }}
      >
        {item.line}
      </span>

      {/* Right badge */}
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
              background: "hsl(var(--success) / 0.15)",
              border: "1px solid hsl(var(--success) / 0.45)",
              fontFamily: fontApp,
              fontSize: "0.7rem",
              fontWeight: 700,
              color: "hsl(var(--success))",
              letterSpacing: "0.04em",
              whiteSpace: "nowrap",
            }}
          >
            <CheckCircle2 size={11} />
            ICP Signal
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
              background: "hsl(var(--destructive) / 0.12)",
              border: "1px solid hsl(var(--destructive) / 0.4)",
              fontFamily: fontApp,
              fontSize: "0.7rem",
              fontWeight: 700,
              color: "hsl(var(--destructive))",
              letterSpacing: "0.04em",
              whiteSpace: "nowrap",
            }}
          >
            <XCircle size={11} />
            Not a signal
          </motion.span>
        )}
        {!isSelected && !isWrong && hover && (
          <motion.span
            key="hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              flexShrink: 0,
              fontFamily: fontApp,
              fontSize: "0.68rem",
              fontWeight: 600,
              color: "hsl(var(--hatch-flow-accent) / 0.6)",
              letterSpacing: "0.06em",
              whiteSpace: "nowrap",
            }}
          >
            tap to mark
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export function LinkedInAutopsy({ screen, onComplete }: LinkedInAutopsyProps) {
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

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);

  const allSignalsFound =
    totalSignals > 0 &&
    selected.size === totalSignals &&
    [...selected].every((i) => signalSet.has(i));

  useEffect(() => {
    if (allSignalsFound) {
      const t = setTimeout(() => onComplete(), 800);
      return () => clearTimeout(t);
    }
  }, [allSignalsFound, onComplete]);

  function handleClick(globalIndex: number) {
    if (selected.has(globalIndex)) return;
    if (signalSet.has(globalIndex)) {
      setSelected((prev) => new Set(prev).add(globalIndex));
    } else {
      setWrongIndex(globalIndex);
      setTimeout(() => setWrongIndex(null), 700);
    }
  }

  const initial = profileName ? profileName.trim().charAt(0).toUpperCase() : "?";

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

        {/* Instruction pill */}
        <div
          style={{
            fontFamily: fontApp,
            fontSize: "0.84rem",
            color: "hsl(var(--foreground) / 0.75)",
            lineHeight: 1.5,
            marginBottom: 14,
            textAlign: "center",
            padding: "11px 20px",
            background: "hsl(var(--muted) / 0.2)",
            borderRadius: 12,
            border: "1px solid hsl(var(--border))",
          }}
        >
          {instruction ?? "Highlight the ICP signals in this LinkedIn profile. Click a line to mark it."}
        </div>

        {/* Signal progress tracker */}
        <SignalTracker found={selected.size} total={totalSignals} />

        {/* Profile card */}
        <div
          style={{
            background: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 20,
            overflow: "hidden",
            boxShadow:
              "0 12px 48px hsl(var(--foreground) / 0.1), 0 4px 16px hsl(var(--foreground) / 0.06)",
          }}
        >
          {/* Banner */}
          <div
            style={{
              height: 110,
              background:
                "linear-gradient(135deg, hsl(var(--hatch-flow-accent) / 0.35) 0%, hsl(var(--hatch-flow-accent) / 0.12) 40%, hsl(var(--muted) / 0.5) 100%)",
              position: "relative",
              overflow: "hidden",
            }}
          >
            {/* Decorative circles */}
            {[
              { size: 180, top: -60, right: -40, opacity: 0.07 },
              { size: 100, top: 20, right: 120, opacity: 0.05 },
              { size: 60, top: -10, left: 60, opacity: 0.06 },
            ].map((c, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  width: c.size,
                  height: c.size,
                  borderRadius: "50%",
                  background: "hsl(var(--hatch-flow-accent))",
                  opacity: c.opacity,
                  top: c.top,
                  right: "right" in c ? c.right : undefined,
                  left: "left" in c ? c.left : undefined,
                }}
              />
            ))}
          </div>

          {/* Profile info */}
          <div style={{ padding: "0 28px 24px", marginTop: -52 }}>
            {/* Avatar */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 18, delay: 0.1 }}
              style={{
                width: 90,
                height: 90,
                borderRadius: "50%",
                background: "linear-gradient(145deg, hsl(var(--hatch-flow-accent) / 0.3), hsl(var(--hatch-flow-accent) / 0.1))",
                border: "4px solid hsl(var(--card))",
                marginBottom: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: fontApp,
                fontWeight: 800,
                fontSize: "2.1rem",
                color: "hsl(var(--hatch-flow-accent))",
                boxShadow:
                  "0 0 0 2px hsl(var(--hatch-flow-accent) / 0.25), 0 8px 24px hsl(var(--foreground) / 0.15)",
              }}
            >
              {initial}
            </motion.div>

            {profileName && (
              <div
                style={{
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1.45rem",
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
                  fontSize: "0.9rem",
                  color: "hsl(var(--muted-foreground))",
                  marginTop: 5,
                  lineHeight: 1.45,
                }}
              >
                {profileHeadline}
              </div>
            )}
            <div
              style={{
                marginTop: 12,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 13px",
                borderRadius: 20,
                background: "hsl(var(--hatch-flow-accent) / 0.08)",
                border: "1px solid hsl(var(--hatch-flow-accent) / 0.2)",
                fontSize: "0.78rem",
                fontFamily: fontApp,
                color: "hsl(var(--foreground) / 0.85)",
                fontWeight: 600,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: "hsl(var(--hatch-flow-accent))",
                  display: "inline-block",
                  boxShadow: "0 0 6px hsl(var(--hatch-flow-accent) / 0.6)",
                }}
              />
              500+ connections
            </div>
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: "hsl(var(--border))", margin: "0 28px" }} />

          {/* Sections */}
          <div style={{ padding: "16px 20px 28px" }}>
            {items.map((item, i) => {
              const isSelected = selected.has(item.globalIndex);
              const isWrong = wrongIndex === item.globalIndex;
              const prev = items[i - 1];
              const showSectionTitle =
                !prev || prev.sectionTitle !== item.sectionTitle;

              return (
                <div key={item.globalIndex}>
                  {showSectionTitle && item.sectionTitle && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        marginTop: i > 0 ? 26 : 8,
                        marginBottom: 12,
                      }}
                    >
                      <div
                        style={{
                          width: 3,
                          height: 16,
                          borderRadius: 2,
                          background: "hsl(var(--hatch-flow-accent))",
                          boxShadow: "0 0 6px hsl(var(--hatch-flow-accent) / 0.5)",
                        }}
                      />
                      <span
                        style={{
                          fontFamily: fontApp,
                          fontWeight: 700,
                          fontSize: "0.68rem",
                          letterSpacing: "0.14em",
                          color: "hsl(var(--hatch-flow-accent) / 0.9)",
                          textTransform: "uppercase",
                        }}
                      >
                        {item.sectionTitle}
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: 1,
                          background: "hsl(var(--border))",
                        }}
                      />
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