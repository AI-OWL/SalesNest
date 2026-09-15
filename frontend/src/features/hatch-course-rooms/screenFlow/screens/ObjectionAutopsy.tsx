"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Microscope, AlertTriangle, Lightbulb, Phone, Target } from "lucide-react";
import type { ObjectionAutopsyScreen, ObjectionTranscriptLine } from "../screenFlowTypes";

type NormalizedLine = {
  speaker: "rep" | "prospect";
  text: string;
  timestamp?: string;
  killMarker?: string;
};

type ViewPhase = "brief" | "live";

export interface ObjectionAutopsyProps {
  screen: ObjectionAutopsyScreen;
  onComplete: () => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  variant?: "learner" | "admin";
}

const fontApp = "var(--font-app)";

function parseStringLine(raw: string): NormalizedLine {
  const rep = raw.match(/^Rep:\s*(.+)$/i);
  if (rep) return { speaker: "rep", text: rep[1].trim() };
  const prospect = raw.match(/^Prospect:\s*(.+)$/i);
  if (prospect) return { speaker: "prospect", text: prospect[1].trim() };
  return { speaker: "prospect", text: raw.trim() };
}

function normalizeTranscript(raw: ObjectionTranscriptLine[] | undefined): NormalizedLine[] {
  if (!raw?.length) return [];
  return raw.map((line) =>
    typeof line === "string"
      ? parseStringLine(line)
      : {
          speaker: line.speaker,
          text: line.text,
          timestamp: line.timestamp,
          killMarker: line.killMarker,
        }
  );
}

export function ObjectionAutopsy({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  variant = "learner",
}: ObjectionAutopsyProps) {
  const { transcript: rawTranscript, killerLineIndex, verdict, caseLabel, caseSub } = screen.payload;

  const transcript = useMemo(() => normalizeTranscript(rawTranscript), [rawTranscript]);

  const verdictObj =
    typeof verdict === "object" && verdict && "finding" in verdict ? verdict : null;
  const verdictStr = typeof verdict === "string" ? verdict : null;

  const [viewPhase, setViewPhase] = useState<ViewPhase>(variant === "admin" ? "live" : "brief");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [wrongIdx, setWrongIdx] = useState<number | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const [showVerdict, setShowVerdict] = useState(false);
  const [wrongHint, setWrongHint] = useState(false);

  useEffect(() => {
    if (showVerdict) onComplete();
  }, [showVerdict, onComplete]);

  function startAutopsy() {
    setViewPhase("live");
    setSelectedIndex(null);
    setWrongIdx(null);
    setWrongCount(0);
    setShowVerdict(false);
    setWrongHint(false);
  }

  function handleClick(index: number) {
    if (showVerdict) return;
    if (index === killerLineIndex) {
      setSelectedIndex(index);
      onCorrect?.();
      setTimeout(() => setShowVerdict(true), 450);
    } else {
      setWrongIdx(index);
      setWrongCount((c) => c + 1);
      setWrongHint(true);
      onWrong?.();
      setTimeout(() => setWrongIdx(null), 500);
      setTimeout(() => setWrongHint(false), 2200);
    }
  }

  const howItWorks = [
    {
      title: "Review the transcript",
      detail: "Read the full call from opening to close.",
    },
    {
      title: "Find the turning point",
      detail: "Select the line where the rep lost the deal.",
    },
    {
      title: "Read the diagnosis",
      detail: "See what went wrong and a stronger response.",
    },
  ];

  if (transcript.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: fontApp, color: "hsl(var(--muted-foreground))" }}>No transcript configured.</p>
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
              <Microscope size={20} style={{ color: "var(--blue)" }} />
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
                Call analysis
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
                {caseLabel ?? "Objection Autopsy"}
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
              {caseSub ??
                "Review a lost call and pinpoint the moment the deal went off track."}
            </p>
            {!caseSub && (
              <p
                style={{
                  margin: 0,
                  fontFamily: fontApp,
                  fontSize: "0.86rem",
                  color: "hsl(var(--muted-foreground))",
                  lineHeight: 1.6,
                }}
              >
                Identify the critical line, then review what went wrong and how the rep
                should have responded.
              </p>
            )}
          </div>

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
          onClick={startAutopsy}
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
          Begin review
        </motion.button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "24px 20px 100px",
        width: "100%",
        overflowY: "auto",
      }}
    >
      <div style={{ width: "100%", maxWidth: 580, display: "flex", flexDirection: "column", gap: 12 }}>
        {/* Status strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "10px 14px",
            borderRadius: 12,
            background: showVerdict ? "var(--bt)" : "var(--s2)",
            border: showVerdict ? "1px solid var(--bb)" : "1px solid var(--line2)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <Target size={14} style={{ color: showVerdict ? "var(--blue)" : "hsl(var(--muted-foreground))", flexShrink: 0 }} />
            <span
              style={{
                fontFamily: fontApp,
                fontSize: "0.82rem",
                fontWeight: 600,
                color: showVerdict ? "var(--blue)" : "hsl(var(--foreground)/0.88)",
              }}
            >
              {showVerdict ? "Turning point identified" : "Select the line where the deal was lost"}
            </span>
          </div>
          {!showVerdict && wrongCount > 0 && (
            <span
              style={{
                fontFamily: fontApp,
                fontSize: "0.72rem",
                fontWeight: 600,
                color: "hsl(var(--muted-foreground))",
                flexShrink: 0,
              }}
            >
              {wrongCount} miss{wrongCount === 1 ? "" : "es"}
            </span>
          )}
        </div>

        <AnimatePresence>
          {wrongHint && !showVerdict && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                background: "var(--rt)",
                border: "1px solid color-mix(in oklab, var(--r) 36%, var(--line2))",
                fontFamily: fontApp,
                fontSize: "0.82rem",
                fontWeight: 600,
                color: "var(--r)",
                textAlign: "center",
              }}
            >
              Not that line — review the transcript again.
            </motion.div>
          )}
        </AnimatePresence>

        {/* Transcript card */}
        <div
          style={{
            background: "var(--s1)",
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: "0 12px 32px hsl(var(--foreground)/0.07)",
          }}
        >
          <div
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--line2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "var(--s2)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Phone size={14} style={{ color: "hsl(var(--muted-foreground))" }} />
              <span
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.68rem",
                  color: "hsl(var(--muted-foreground))",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                }}
              >
                Call transcript
              </span>
            </div>
            <span
              style={{
                fontFamily: fontApp,
                fontSize: "0.72rem",
                color: "hsl(var(--muted-foreground))",
              }}
            >
              {transcript.length} lines
            </span>
          </div>

          <div style={{ padding: "16px 14px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
            {transcript.map((line, i) => (
              <TranscriptBubble
                key={i}
                line={line}
                isKilled={selectedIndex === i}
                isWrong={wrongIdx === i}
                disabled={showVerdict}
                onClick={() => handleClick(i)}
              />
            ))}
          </div>

          <AnimatePresence>
            {showVerdict && (verdictObj || verdictStr) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{ borderTop: "1px solid var(--line2)", overflow: "hidden" }}
              >
                <div
                  style={{
                    padding: "14px 16px",
                    background: "var(--s2)",
                    borderBottom: "1px solid var(--line2)",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: "var(--bt)",
                      border: "1px solid var(--bb)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Microscope size={14} style={{ color: "var(--blue)" }} />
                  </div>
                  <span
                    style={{
                      fontFamily: fontApp,
                      fontWeight: 800,
                      fontSize: "0.88rem",
                      color: "hsl(var(--foreground))",
                    }}
                  >
                    Autopsy result
                  </span>
                </div>

                <div style={{ padding: "16px 16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
                  {(verdictObj?.finding || verdictStr) && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.12 }}
                      style={{
                        padding: "14px 16px",
                        borderRadius: 12,
                        background: "var(--at)",
                        border: "1px solid var(--ab)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10 }}>
                        <AlertTriangle size={13} style={{ color: "var(--a)" }} />
                        <span
                          style={{
                            fontFamily: fontApp,
                            fontSize: "0.65rem",
                            fontWeight: 700,
                            letterSpacing: "0.08em",
                            color: "var(--a)",
                            textTransform: "uppercase",
                          }}
                        >
                          Why the deal died
                        </span>
                      </div>
                      <p
                        style={{
                          fontFamily: fontApp,
                          fontSize: "0.88rem",
                          lineHeight: 1.6,
                          color: "hsl(var(--foreground)/0.92)",
                          margin: 0,
                        }}
                        dangerouslySetInnerHTML={{
                          __html: verdictObj?.finding ?? verdictStr ?? "",
                        }}
                      />
                    </motion.div>
                  )}

                  {verdictObj?.fix && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.24 }}
                      style={{
                        padding: "14px 16px",
                        borderRadius: 12,
                        background: "var(--bt)",
                        border: "1px solid var(--bb)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10 }}>
                        <Lightbulb size={13} style={{ color: "var(--blue)" }} />
                        <span
                          style={{
                            fontFamily: fontApp,
                            fontSize: "0.65rem",
                            fontWeight: 700,
                            letterSpacing: "0.08em",
                            color: "var(--blue)",
                            textTransform: "uppercase",
                          }}
                        >
                          Better response
                        </span>
                      </div>
                      <p
                        style={{
                          fontFamily: fontApp,
                          fontSize: "0.88rem",
                          lineHeight: 1.6,
                          color: "hsl(var(--foreground)/0.92)",
                          margin: 0,
                          fontStyle: "italic",
                        }}
                        dangerouslySetInnerHTML={{ __html: verdictObj.fix }}
                      />
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

function TranscriptBubble({
  line,
  isKilled,
  isWrong,
  disabled,
  onClick,
}: {
  line: NormalizedLine;
  isKilled: boolean;
  isWrong: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const isRep = line.speaker === "rep";
  const label = isRep ? "Rep" : "Prospect";

  return (
    <motion.div
      animate={
        isWrong
          ? { x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.35 } }
          : isKilled
          ? { scale: [1, 1.015, 1], transition: { duration: 0.28 } }
          : {}
      }
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: isRep ? "flex-end" : "flex-start",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 5,
          paddingLeft: isRep ? 0 : 2,
          paddingRight: isRep ? 2 : 0,
        }}
      >
        <span
          style={{
            fontFamily: fontApp,
            fontSize: "0.62rem",
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: isRep ? "var(--blue)" : "hsl(var(--muted-foreground))",
          }}
        >
          {label}
        </span>
        {line.timestamp && (
          <span
            style={{
              fontFamily: fontApp,
              fontSize: "0.62rem",
              color: "hsl(var(--muted-foreground)/0.85)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {line.timestamp}
          </span>
        )}
      </div>

      <motion.button
        type="button"
        onClick={onClick}
        disabled={disabled && !isKilled}
        whileHover={!disabled && !isKilled ? { scale: 1.01 } : undefined}
        whileTap={!disabled && !isKilled ? { scale: 0.99 } : undefined}
        style={{
          maxWidth: "88%",
          textAlign: "left",
          padding: "12px 14px",
          borderRadius: isRep ? "12px 4px 12px 12px" : "4px 12px 12px 12px",
          border: isKilled
            ? "1.5px solid hsl(var(--destructive)/0.55)"
            : isWrong
            ? "1.5px solid color-mix(in oklab, var(--r) 40%, var(--line2))"
            : "1px solid var(--line2)",
          borderLeft: !isRep
            ? isKilled
              ? "3px solid hsl(var(--destructive))"
              : "3px solid var(--line2)"
            : undefined,
          borderRight: isRep
            ? isKilled
              ? "3px solid hsl(var(--destructive))"
              : "3px solid var(--blue)"
            : undefined,
          background: isKilled
            ? "hsl(var(--destructive)/0.1)"
            : isWrong
            ? "var(--rt)"
            : isRep
            ? "color-mix(in oklab, var(--blue) 8%, var(--s1))"
            : "var(--s2)",
          cursor: disabled ? (isKilled ? "default" : "not-allowed") : "pointer",
          outline: "none",
          boxShadow: isKilled ? "0 0 0 3px hsl(var(--destructive)/0.12)" : "none",
          opacity: disabled && !isKilled ? 0.72 : 1,
          transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s",
        }}
      >
        <span
          style={{
            fontFamily: fontApp,
            fontSize: "0.88rem",
            lineHeight: 1.55,
            color: "hsl(var(--foreground)/0.92)",
            fontWeight: isKilled ? 600 : 400,
            display: "block",
          }}
        >
          {line.text}
        </span>

        <AnimatePresence>
          {isKilled && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              style={{
                marginTop: 10,
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 10px",
                borderRadius: 99,
                background: "hsl(var(--destructive))",
                fontFamily: fontApp,
                fontSize: "0.65rem",
                fontWeight: 700,
                letterSpacing: "0.04em",
                color: "hsl(var(--destructive-foreground))",
              }}
            >
              {line.killMarker ?? "Turning point"}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>
    </motion.div>
  );
}
