"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Microscope, AlertTriangle, Lightbulb, Phone } from "lucide-react";
import type { ObjectionAutopsyScreen, ObjectionTranscriptLine } from "../screenFlowTypes";

type NormalizedLine = {
  speaker: "rep" | "prospect";
  text: string;
  timestamp?: string;
  killMarker?: string;
};

export interface ObjectionAutopsyProps {
  screen: ObjectionAutopsyScreen;
  onComplete: () => void;
}

const fontApp = "var(--font-app)";

export function ObjectionAutopsy({ screen, onComplete }: ObjectionAutopsyProps) {
  const { transcript: rawTranscript, killerLineIndex, verdict } = screen.payload;

  const transcript = useMemo((): NormalizedLine[] => {
    if (!rawTranscript?.length) return [];
    return rawTranscript.map((line: ObjectionTranscriptLine) =>
      typeof line === "string"
        ? { speaker: "prospect" as const, text: line }
        : { speaker: line.speaker, text: line.text, timestamp: line.timestamp, killMarker: line.killMarker }
    );
  }, [rawTranscript]);

  const verdictObj =
    typeof verdict === "object" && verdict && "finding" in verdict ? verdict : null;
  const verdictStr = typeof verdict === "string" ? verdict : null;

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [wrongIdx, setWrongIdx] = useState<number | null>(null);
  const [showVerdict, setShowVerdict] = useState(false);

  useEffect(() => {
    if (showVerdict) onComplete();
  }, [showVerdict, onComplete]);

  function handleClick(index: number) {
    if (showVerdict) return;
    if (index === killerLineIndex) {
      setSelectedIndex(index);
      setTimeout(() => setShowVerdict(true), 400);
    } else {
      setWrongIdx(index);
      setTimeout(() => setWrongIdx(null), 600);
    }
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
      <div style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 14 }}>

        {/* ── Briefing card ── */}
        <div
          style={{
            borderRadius: 16,
            overflow: "hidden",
            border: "1px solid var(--line2)",
            background: "var(--s1)",
            boxShadow: "0 4px 24px hsl(var(--foreground) / 0.08)",
          }}
        >
          {/* Header bar */}
          <div
            style={{
              background: "linear-gradient(135deg, color-mix(in oklab, var(--blue) 24%, var(--s1)) 0%, var(--s1) 100%)",
              padding: "16px 20px",
              display: "flex",
              alignItems: "center",
              gap: 12,
              borderBottom: "1px solid var(--line2)",
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "color-mix(in oklab, var(--blue) 14%, var(--s2))",
                border: "1px solid var(--line2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Microscope size={18} style={{ color: "var(--blue)" }} />
            </div>
            <div>
              <div
                style={{
                  fontFamily: fontApp,
                  fontWeight: 800,
                  fontSize: "1.1rem",
                  color: "hsl(var(--foreground))",
                  letterSpacing: "0.01em",
                }}
              >
                Objection Autopsy
              </div>
              <div
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.72rem",
                  color: "hsl(var(--muted-foreground))",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  fontWeight: 600,
                  marginTop: 2,
                }}
              >
                Find the kill shot
              </div>
            </div>
          </div>

          {/* Instructions */}
          <div
            style={{
              background: "var(--s1)",
              padding: "14px 20px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <p
              style={{
                fontFamily: fontApp,
                fontSize: "0.88rem",
                color: "hsl(var(--foreground) / 0.85)",
                lineHeight: 1.55,
                margin: 0,
              }}
            >
              This call failed. Read the transcript and tap the{" "}
              <strong style={{ color: "var(--blue)" }}>exact line</strong> where
              the rep lost the deal.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {["Read carefully", "Tap the killer line", "See the autopsy"].map((s, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 11px",
                    borderRadius: 99,
                    background: "var(--s2)",
                    border: "1px solid var(--line2)",
                    fontFamily: fontApp,
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    color: "hsl(var(--foreground) / 0.7)",
                  }}
                >
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: "color-mix(in oklab, var(--blue) 16%, var(--s2))",
                      border: "1px solid color-mix(in oklab, var(--blue) 42%, transparent)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.62rem",
                      fontWeight: 800,
                      color: "var(--blue)",
                      flexShrink: 0,
                    }}
                  >
                    {i + 1}
                  </span>
                  {s}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Transcript card ── */}
        <div
          style={{
            background: "hsl(var(--card))",
            border: "1px solid var(--line2)",
            borderRadius: 16,
            overflow: "hidden",
            boxShadow: "0 4px 20px hsl(var(--foreground) / 0.07)",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "12px 18px",
              borderBottom: "1px solid var(--line2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "var(--s2)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Phone size={13} style={{ color: "hsl(var(--muted-foreground))" }} />
              <span
                style={{
                  fontFamily: fontApp,
                  fontSize: "0.68rem",
                  color: "hsl(var(--muted-foreground))",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  fontWeight: 600,
                }}
              >
                Call Transcript
              </span>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <SpeakerPill label="PROSPECT" color="hsl(var(--muted-foreground))" />
              <SpeakerPill label="REP" color="var(--blue)" />
            </div>
          </div>

          {/* Chat bubbles */}
          <div style={{ padding: "16px 14px", display: "flex", flexDirection: "column", gap: 4 }}>
            {transcript.map((line, i) => (
              <TranscriptBubble
                key={i}
                line={line}
                index={i}
                isKilled={selectedIndex === i}
                isWrong={wrongIdx === i}
                onClick={() => handleClick(i)}
              />
            ))}
          </div>

          {/* ── Autopsy result ── */}
          <AnimatePresence>
            {showVerdict && (verdictObj || verdictStr) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{ borderTop: "1px solid var(--line2)", overflow: "hidden" }}
              >
                {/* Result header */}
                <div
                  style={{
                    padding: "14px 18px",
                    background: "linear-gradient(90deg, color-mix(in oklab, var(--blue) 10%, var(--s2)) 0%, var(--s2) 100%)",
                    borderBottom: "1px solid var(--line2)",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 8,
                      background: "color-mix(in oklab, var(--blue) 14%, var(--s2))",
                      border: "1px solid color-mix(in oklab, var(--blue) 40%, transparent)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Microscope size={15} style={{ color: "var(--blue)" }} />
                  </div>
                  <span
                    style={{
                      fontFamily: fontApp,
                      fontWeight: 800,
                      fontSize: "0.9rem",
                      color: "hsl(var(--foreground))",
                      letterSpacing: "0.04em",
                    }}
                  >
                    AUTOPSY RESULT
                  </span>
                </div>

                <div style={{ padding: "18px 18px 22px", display: "flex", flexDirection: "column", gap: 16 }}>
                  {/* Why it died */}
                  {(verdictObj?.finding || verdictStr) && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.15 }}
                      style={{
                        padding: "14px 16px",
                        borderRadius: 12,
                        background: "hsl(var(--destructive) / 0.07)",
                        border: "1px solid hsl(var(--destructive) / 0.25)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                          marginBottom: 10,
                        }}
                      >
                        <AlertTriangle size={13} style={{ color: "hsl(var(--destructive))" }} />
                        <span
                          style={{
                            fontFamily: fontApp,
                            fontSize: "0.65rem",
                            fontWeight: 700,
                            letterSpacing: "0.1em",
                            color: "hsl(var(--destructive))",
                            textTransform: "uppercase",
                          }}
                        >
                          Why the deal died
                        </span>
                      </div>
                      <p
                        style={{
                          fontFamily: fontApp,
                          fontSize: "0.86rem",
                          lineHeight: 1.6,
                          color: "hsl(var(--foreground) / 0.9)",
                          margin: 0,
                        }}
                        dangerouslySetInnerHTML={{
                          __html: verdictObj?.finding ?? verdictStr ?? "",
                        }}
                      />
                    </motion.div>
                  )}

                  {/* Better response */}
                  {verdictObj?.fix && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3 }}
                      style={{
                        padding: "14px 16px",
                        borderRadius: 12,
                        background: "color-mix(in oklab, var(--blue) 8%, var(--s1))",
                        border: "1px solid color-mix(in oklab, var(--blue) 28%, transparent)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                          marginBottom: 10,
                        }}
                      >
                        <Lightbulb size={13} style={{ color: "var(--blue)" }} />
                        <span
                          style={{
                            fontFamily: fontApp,
                            fontSize: "0.65rem",
                            fontWeight: 700,
                            letterSpacing: "0.1em",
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
                          fontSize: "0.86rem",
                          lineHeight: 1.6,
                          color: "hsl(var(--foreground) / 0.9)",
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

// ── Speaker pill ──────────────────────────────────────────────────────────────
function SpeakerPill({ label, color }: { label: string; color: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "3px 9px",
        borderRadius: 99,
        background: "var(--s2)",
        border: "1px solid var(--line2)",
        fontFamily: fontApp,
        fontSize: "0.62rem",
        fontWeight: 700,
        color,
        letterSpacing: "0.08em",
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: color,
          display: "inline-block",
        }}
      />
      {label}
    </div>
  );
}

// ── Transcript bubble ─────────────────────────────────────────────────────────
function TranscriptBubble({
  line,
  index,
  isKilled,
  isWrong,
  onClick,
}: {
  line: NormalizedLine;
  index: number;
  isKilled: boolean;
  isWrong: boolean;
  onClick: () => void;
}) {
  const isRep = line.speaker === "rep";
  const [hover, setHover] = useState(false);

  // Rep bubbles align right, prospect align left — like a real chat
  return (
    <motion.div
      animate={
        isWrong
          ? { x: [0, -7, 7, -5, 5, -2, 2, 0], transition: { duration: 0.4 } }
          : isKilled
          ? { scale: [1, 1.02, 1], transition: { duration: 0.3 } }
          : {}
      }
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: isRep ? "flex-end" : "flex-start",
        marginBottom: 6,
      }}
    >
      {/* Speaker label */}
      <span
        style={{
          fontFamily: fontApp,
          fontSize: "0.6rem",
          fontWeight: 700,
          letterSpacing: "0.1em",
          color: isRep ? "color-mix(in oklab, var(--blue) 78%, white)" : "hsl(var(--muted-foreground))",
          marginBottom: 4,
          paddingLeft: isRep ? 0 : 4,
          paddingRight: isRep ? 4 : 0,
        }}
      >
        {isRep ? "REP" : "PROSPECT"}
      </span>

      {/* Bubble */}
      <motion.button
        type="button"
        onClick={onClick}
        onHoverStart={() => setHover(true)}
        onHoverEnd={() => setHover(false)}
        style={{
          maxWidth: "85%",
          textAlign: "left",
          padding: "10px 14px",
          borderRadius: isRep ? "14px 4px 14px 14px" : "4px 14px 14px 14px",
          border: isKilled
            ? "1.5px solid hsl(var(--destructive) / 0.6)"
            : isWrong
            ? "1.5px solid hsl(var(--destructive) / 0.3)"
            : hover
            ? `1.5px solid ${isRep ? "color-mix(in oklab, var(--blue) 50%, transparent)" : "var(--line2)"}`
            : `1px solid ${isRep ? "color-mix(in oklab, var(--blue) 28%, transparent)" : "var(--line2)"}`,
          background: isKilled
            ? "hsl(var(--destructive) / 0.12)"
            : isWrong
            ? "hsl(var(--destructive) / 0.06)"
            : isRep
            ? hover
              ? "color-mix(in oklab, var(--blue) 12%, var(--s1))"
              : "color-mix(in oklab, var(--blue) 7%, var(--s1))"
            : hover
            ? "var(--s2)"
            : "color-mix(in oklab, var(--s2) 78%, var(--s1))",
          cursor: isKilled ? "default" : "pointer",
          outline: "none",
          boxShadow: isKilled
            ? "0 0 20px hsl(var(--destructive) / 0.15)"
            : hover
            ? "0 2px 12px hsl(var(--foreground) / 0.08)"
            : "none",
          transition: "background 0.15s, border-color 0.15s, box-shadow 0.15s",
          position: "relative",
        }}
      >
        <span
          style={{
            fontFamily: fontApp,
            fontSize: "0.88rem",
            lineHeight: 1.5,
            color: isKilled
              ? "hsl(var(--foreground))"
              : "hsl(var(--foreground) / 0.88)",
            fontWeight: isKilled ? 600 : 400,
            display: "block",
          }}
        >
          {line.text}
        </span>

        {/* Kill badge */}
        <AnimatePresence>
          {isKilled && (
            <motion.div
              initial={{ opacity: 0, scale: 0.7, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.1 }}
              style={{
                marginTop: 8,
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 10px",
                borderRadius: 99,
                background: "hsl(var(--destructive))",
                fontFamily: fontApp,
                fontSize: "0.65rem",
                fontWeight: 700,
                letterSpacing: "0.08em",
                color: "hsl(var(--destructive-foreground))",
              }}
            >
              💀 DEAL DIED HERE
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hover hint */}
        <AnimatePresence>
          {hover && !isKilled && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                position: "absolute",
                top: "50%",
                transform: `translateY(-50%) ${isRep ? "translateX(calc(-100% - 8px))" : "translateX(calc(100% + 8px))"}`,
                [isRep ? "right" : "left"]: "100%",
                fontFamily: fontApp,
                fontSize: "0.62rem",
                fontWeight: 600,
                color: "hsl(var(--muted-foreground))",
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              tap to mark
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </motion.div>
  );
}