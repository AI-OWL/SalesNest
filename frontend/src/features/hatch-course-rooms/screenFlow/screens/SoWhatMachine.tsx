"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { SoWhatScreen } from "../screenFlowTypes";

const fontApp = "var(--font-app)";

/** Typing indicator when coach is "thinking". */
function TypingDots() {
  return (
    <div style={{ display: "flex", gap: 5, alignItems: "center", padding: "8px 0 4px" }}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          animate={{ y: [0, -5, 0], opacity: [0.45, 1, 0.45] }}
          transition={{ duration: 0.55, repeat: Infinity, delay: i * 0.14 }}
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: "hsl(var(--muted-foreground) / 0.55)",
          }}
        />
      ))}
    </div>
  );
}

export interface SoWhatMachineProps {
  screen: SoWhatScreen;
  onComplete: () => void;
  /** When false, hide the red ACTIVITY pill in the header (used in admin preview). */
  showActivityPill?: boolean;
}

const LADDER_LEVELS = [
  { id: "operational", pill: "SURFACE", placeholder: "What do they gain or avoid?" },
  { id: "strategic", pill: "DEEPER", placeholder: "What can they actually DO now that they couldn't before?" },
  { id: "core", pill: "CORE", placeholder: "The ultimate reason they'd pay for this..." },
] as const;

/** No AI scoring — only block obvious junk so learners type a real phrase. */
function validateDrillAnswer(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 12) return "A bit more detail — aim for at least one full sentence.";
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 3) return "Use at least three words so your answer is concrete.";
  const compact = t.replace(/\s/g, "");
  if (compact.length >= 8 && /^(.)\1+$/.test(compact)) return "That doesn’t look like a real answer — try describing the buyer outcome.";
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.45) return "Use mostly words (not symbols or numbers only).";
  const w0 = (words[0] ?? "").toLowerCase();
  if (words.length <= 3 && /^(asdf|qwerty|test|lol|ok|yes|no|idk|abc|blah)$/i.test(w0)) {
    return "Share a serious answer in your own words — there’s no right or wrong grade.";
  }
  return null;
}

/** Feature line: shorter bar than ladder answers, still blocks one-word spam. */
function validateFeatureLine(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 2) return null;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 2) return "Use at least two words (e.g. “live call coaching”).";
  if (t.length < 8) return "Add a little more so it’s clearly a real feature.";
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.5) return "Use letters — not just symbols or numbers.";
  const w0 = words[0]!.toLowerCase();
  if (/^(asdf|qwerty|test|lol|ok|abc|blah|foo|bar)$/i.test(w0) && words.length < 3) {
    return "Name something you actually sell.";
  }
  return null;
}

export function SoWhatMachine({ screen, onComplete, showActivityPill = true }: SoWhatMachineProps) {
  const { featurePrompt, soWhatPrompts } = screen.payload;
  const prompts = (soWhatPrompts as [string, string, string]) ?? [
    "So what does that mean for the buyer?",
    "So what happens if they don't have that?",
    "So what's the one outcome they care about?",
  ];

  const [feature, setFeature] = useState("");
  const [phase, setPhase] = useState<"feature" | "so_what">("feature");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [reply, setReply] = useState("");
  const [showTypingForStep, setShowTypingForStep] = useState<number | null>(null);
  const [featureHint, setFeatureHint] = useState<string | null>(null);
  const [replyHint, setReplyHint] = useState<string | null>(null);

  const featureErr = feature.trim().length >= 2 ? validateFeatureLine(feature) : null;
  const canStart = feature.trim().length >= 2 && !featureErr;
  const replyErr = reply.trim().length >= 1 ? validateDrillAnswer(reply) : null;
  const canReply = Boolean(reply.trim()) && !replyErr;
  const submitted = phase === "so_what";
  const done = answers.length === 3;

  function handleStart() {
    const fe = validateFeatureLine(feature);
    if (fe) {
      setFeatureHint(fe);
      return;
    }
    setFeatureHint(null);
    if (!canStart) return;
    setPhase("so_what");
    setStep(0);
    setAnswers([]);
    setReply("");
  }

  function handleReply() {
    const err = validateDrillAnswer(reply);
    if (err) {
      setReplyHint(err);
      return;
    }
    setReplyHint(null);
    if (!canReply) return;
    const next = [...answers, reply.trim()];
    setAnswers(next);
    setReply("");
    if (next.length === 3) {
      onComplete();
    } else {
      setStep((s) => s + 1);
    }
  }

  function onKey(e: React.KeyboardEvent, fn: () => void) {
    if (e.key === "Enter") fn();
  }

  // Brief "person is typing" animation when assistant is about to ask
  useEffect(() => {
    if (phase !== "so_what" || done) return;
    setShowTypingForStep(step);
    const t = setTimeout(() => setShowTypingForStep(null), 700);
    return () => clearTimeout(t);
  }, [phase, step, done]);

  const progressPct = submitted ? (answers.length / 3) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        width: "100%",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <div style={{ flex: 1, overflowY: "auto", padding: "24px 20px 100px", display: "flex", flexDirection: "column", alignItems: "center" }}>
        {/* Top: Activity card — title, description, progress bar (global ACTIVITY pill removed for cleaner UI) */}
        <div style={{
          width: "100%",
          maxWidth: 560,
          background: "var(--s1)",
          border: "1px solid var(--line2)",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 24,
          boxShadow: "0 8px 26px hsl(var(--foreground) / 0.07)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <h2 style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1.2rem", color: "hsl(var(--foreground))", margin: 0 }}>
              The &quot;So What?&quot; Drill
            </h2>
          </div>
          <p style={{ fontFamily: fontApp, fontSize: "0.9rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.55, marginBottom: 16 }}>
            {featurePrompt ?? "Type one feature of your product. Your coach will push you 3 levels deeper — by the end you'll have the real reason someone buys."}
          </p>
          <p style={{ fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--muted-foreground) / 0.9)", lineHeight: 1.5, marginTop: -8, marginBottom: 16 }}>
            There’s no graded right answer — just real sentences so you actually think it through.
          </p>
          <div style={{
            height: 4,
            borderRadius: 2,
            width: "100%",
            overflow: "hidden",
            display: "flex",
            flexDirection: "row",
            border: "1px solid var(--line2)",
            background: "var(--s2)",
          }}>
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              style={{ height: "100%", background: "var(--blue)", borderRadius: 2, minWidth: 0 }}
            />
            <div style={{ flex: 1, height: "100%", background: "var(--line2)", borderRadius: 2 }} />
          </div>
        </div>

        {/* Feature input or chat */}
        {!submitted && (
          <div style={{ width: "100%", maxWidth: 560 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "stretch" }}>
              <input
                type="text"
                value={feature}
                onChange={(e) => {
                  setFeature(e.target.value);
                  setFeatureHint(null);
                }}
                onKeyDown={(e) => onKey(e, handleStart)}
                placeholder="e.g. Hatch roleplay, analytics dashboard..."
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: "var(--s1)",
                  border: "1px solid var(--line2)",
                  borderRadius: 10,
                  padding: "14px 18px",
                  fontFamily: fontApp,
                  fontSize: "0.9rem",
                  color: "hsl(var(--foreground))",
                  outline: "none",
                }}
              />
              <motion.button
                onClick={handleStart}
                disabled={!canStart}
                whileHover={canStart ? { scale: 1.02 } : {}}
                whileTap={canStart ? { scale: 0.98 } : {}}
                style={{
                  background: canStart ? "var(--blue)" : "var(--s2)",
                  color: canStart ? "white" : "hsl(var(--muted-foreground))",
                  border: "1px solid var(--line2)",
                  borderRadius: 10,
                  padding: "14px 20px",
                  fontFamily: fontApp,
                  fontWeight: 600,
                  fontSize: "0.9rem",
                  cursor: canStart ? "pointer" : "not-allowed",
                  outline: "none",
                }}
              >
                →
              </motion.button>
            </div>
            {featureHint && (
              <p style={{ marginTop: 10, fontFamily: fontApp, fontSize: "0.8rem", color: "hsl(var(--warning))" }}>{featureHint}</p>
            )}
          </div>
        )}

        {/* Chat: coach bubbles + user bubbles */}
        <div style={{ width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 20, marginTop: 24 }}>
          <AnimatePresence>
            {phase === "so_what" && (
              <>
                {feature.trim() && (
                  <ChatRow align="right">
                    <ChatBubble type="user" text={feature.trim()} />
                  </ChatRow>
                )}
                {([0, 1, 2] as const).map((i) => {
                  const show = i <= step || answers[i] != null;
                  const answered = answers[i] != null;
                  const isCurrent = i === step && !done;
                  const isTyping = showTypingForStep === i;
                  if (!show) return null;
                  return (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      <ChatRow align="left" wide>
                        {isTyping ? (
                          <SoWhatCoachBubble level={i + 1} pill={LADDER_LEVELS[i].pill} typing />
                        ) : (
                          <div style={{ width: "100%" }}>
                            <SoWhatCoachBubble
                              level={i + 1}
                              pill={LADDER_LEVELS[i].pill}
                              text={prompts[i]}
                              replySlot={
                                isCurrent && !answered ? (
                                  <div
                                    style={{
                                      display: "flex",
                                      gap: 10,
                                      marginTop: 16,
                                      paddingTop: 16,
                                      borderTop: "1px solid var(--line2)",
                                      alignItems: "center",
                                    }}
                                  >
                                    <input
                                      autoFocus
                                      type="text"
                                      value={reply}
                                      onChange={(e) => {
                                        setReply(e.target.value);
                                        setReplyHint(null);
                                      }}
                                      onKeyDown={(e) => onKey(e, handleReply)}
                                      placeholder={LADDER_LEVELS[i].placeholder}
                                      style={{
                                        flex: 1,
                                        minWidth: 0,
                                        background: "var(--s2)",
                                        border: "1px solid var(--line2)",
                                        borderRadius: 10,
                                        padding: "12px 16px",
                                        fontFamily: fontApp,
                                        fontSize: "0.88rem",
                                        outline: "none",
                                        color: "hsl(var(--foreground))",
                                      }}
                                    />
                                    <motion.button
                                      onClick={handleReply}
                                      disabled={!canReply}
                                      whileHover={canReply ? { scale: 1.02 } : {}}
                                      whileTap={canReply ? { scale: 0.98 } : {}}
                                      style={{
                                        background: canReply ? "var(--blue)" : "var(--s2)",
                                        color: canReply ? "white" : "hsl(var(--muted-foreground))",
                                        border: "1px solid var(--line2)",
                                        borderRadius: 10,
                                        padding: "12px 18px",
                                        fontFamily: fontApp,
                                        fontWeight: 600,
                                        fontSize: "0.88rem",
                                        cursor: !canReply ? "not-allowed" : "pointer",
                                        outline: "none",
                                      }}
                                    >
                                      →
                                    </motion.button>
                                  </div>
                                ) : null
                              }
                            />
                            {isCurrent && !answered && replyHint && (
                              <p
                                style={{
                                  marginTop: 8,
                                  fontFamily: fontApp,
                                  fontSize: "0.78rem",
                                  color: "hsl(var(--warning))",
                                }}
                              >
                                {replyHint}
                              </p>
                            )}
                          </div>
                        )}
                      </ChatRow>
                      {answered && (
                        <ChatRow align="right">
                          <ChatBubble type="user" text={answers[i]} />
                        </ChatRow>
                      )}
                    </div>
                  );
                })}
                {done && (
                  <>
                    <ChatRow align="center">
                      <motion.div
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.35 }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "16px 24px",
                          borderRadius: 12,
                          background: "hsl(var(--success) / 0.1)",
                          border: "1px solid hsl(var(--success) / 0.35)",
                        }}
                      >
                        <span style={{ fontSize: "1.2rem", color: "hsl(var(--success))" }}>✓</span>
                        <span style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.95rem", color: "hsl(var(--success))" }}>
                          Value prop found — complete!
                        </span>
                      </motion.div>
                    </ChatRow>
                    <ChatRow align="left" wide>
                      <SoWhatCoachBubble
                        level={3}
                        pill="CORE"
                        text="That's it. This is what your buyer actually cares about. Lead with this on every call."
                        final
                      />
                    </ChatRow>
                  </>
                )}
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

function ChatRow({
  align,
  children,
  wide,
}: {
  align: "left" | "right" | "center";
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start",
        alignItems: "flex-end",
        width: "100%",
      }}
    >
      <div style={{ width: "100%", maxWidth: wide ? "100%" : align === "right" ? "88%" : "100%" }}>{children}</div>
    </div>
  );
}

/** Coach bubble: level badge + question with left accent stripe. */
function SoWhatCoachBubble({
  level,
  pill,
  text = "",
  replySlot,
  typing = false,
  final = false,
}: {
  level: number;
  pill: string;
  text?: string;
  replySlot?: React.ReactNode;
  typing?: boolean;
  final?: boolean;
}) {
  const accentColor = final ? "hsl(var(--success))" : "var(--blue)";
  const accentSoft = final ? "hsl(var(--success) / 0.1)" : "var(--bt)";
  const accentBorder = final ? "hsl(var(--success) / 0.35)" : "var(--bb)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      style={{
        position: "relative",
        width: "100%",
        background: "var(--s1)",
        border: `1px solid ${final ? accentBorder : "var(--line2)"}`,
        borderRadius: 16,
        padding: "16px 18px 18px 20px",
        boxShadow: "0 8px 24px hsl(var(--foreground) / 0.05)",
        overflow: "hidden",
      }}
    >
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: 3,
          background: accentColor,
        }}
      />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontFamily: fontApp,
            fontSize: "0.58rem",
            fontWeight: 800,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: accentColor,
          }}
        >
          Coach
        </span>
        {!final && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              borderRadius: 999,
              border: `1px solid ${accentBorder}`,
              background: accentSoft,
              padding: "4px 10px",
              fontFamily: fontApp,
              fontSize: "0.58rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--t2)",
            }}
          >
            <span style={{ color: accentColor }}>{pill}</span>
            <span style={{ opacity: 0.45 }}>·</span>
            <span>Level {level}/3</span>
          </span>
        )}
        {final && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              borderRadius: 999,
              border: `1px solid ${accentBorder}`,
              background: accentSoft,
              padding: "4px 10px",
              fontFamily: fontApp,
              fontSize: "0.58rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "hsl(var(--success))",
            }}
          >
            Wrap-up
          </span>
        )}
      </div>

      {typing ? (
        <TypingDots />
      ) : (
        <p
          style={{
            margin: 0,
            fontFamily: fontApp,
            fontSize: final ? "0.94rem" : "1rem",
            lineHeight: 1.62,
            fontWeight: final ? 600 : 500,
            color: "var(--t1)",
            letterSpacing: "-0.01em",
          }}
        >
          {text}
        </p>
      )}

      {replySlot}
    </motion.div>
  );
}

/** Learner reply bubble. */
function ChatBubble({ type, text = "" }: { type: "user"; text?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{
        marginLeft: "auto",
        maxWidth: "92%",
        background: "var(--s2)",
        border: "1px solid var(--line2)",
        padding: "12px 16px 14px",
        borderRadius: "16px 16px 4px 16px",
        boxShadow: "0 4px 14px hsl(var(--foreground) / 0.04)",
      }}
    >
      <div
        style={{
          fontFamily: fontApp,
          fontSize: "0.56rem",
          fontWeight: 800,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: "var(--t2)",
          marginBottom: 6,
          textAlign: "right",
        }}
      >
        You
      </div>
      <p
        style={{
          margin: 0,
          fontFamily: fontApp,
          fontSize: "0.9rem",
          lineHeight: 1.55,
          color: "var(--t1)",
          textAlign: "right",
        }}
      >
        {text}
      </p>
    </motion.div>
  );
}
