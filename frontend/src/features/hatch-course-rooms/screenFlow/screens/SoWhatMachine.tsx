"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { authFetch } from "@/lib/api/authFetch";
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
  onWrong?: () => void;
  onCorrect?: () => void;
  /** When false, hide the red ACTIVITY pill in the header (used in admin preview). */
  showActivityPill?: boolean;
  variant?: "learner" | "admin";
}

const LADDER_LEVELS = [
  { id: "operational", pill: "SURFACE", placeholder: "What do they gain or avoid?" },
  { id: "strategic", pill: "DEEPER", placeholder: "What can they actually DO now that they couldn't before?" },
  { id: "core", pill: "CORE", placeholder: "The ultimate reason they'd pay for this..." },
] as const;

type GradeResult = {
  passed: boolean;
  score: number;
  feedback: string;
  tip?: string;
  dna_alignment?: string;
};

const FEATURE_COACH_HINT =
  "Write a real product feature from your company, something buyers would recognize from how you sell.";
const ANSWER_COACH_HINT =
  "Write this in terms of your company: what your buyers gain, avoid, or pay for.";

/** Map API/transport errors to coaching copy (never show raw “Not Found”). */
function friendlyGradeError(raw: string | null | undefined, kind: "feature" | "ladder"): string {
  const t = (raw || "").trim();
  if (!t) return kind === "feature" ? FEATURE_COACH_HINT : ANSWER_COACH_HINT;
  if (/not\s*found|status\s*404|failed with status|internal server|unauthorized|forbidden|network/i.test(t)) {
    return kind === "feature" ? FEATURE_COACH_HINT : ANSWER_COACH_HINT;
  }
  return t;
}

function stripDashPunctuation(s: string): string {
  return s
    .replace(/\s*[—–]\s*/g, ". ")
    .replace(/\s+-\s+/g, ". ")
    .replace(/\.\s*\./g, ".")
    .trim();
}

/** Format fail coaching without stiff “Tip:” essay tone. */
function formatCoachHint(feedback: string, tip?: string, fallback?: string): string {
  const fb = stripDashPunctuation((feedback || "").trim() || fallback || ANSWER_COACH_HINT);
  const tp = stripDashPunctuation((tip || "").trim().replace(/^tip:\s*/i, ""));
  if (!tp) return fb;
  return `${fb}\n\nTry this: ${tp}`;
}

/** Catch keyboard mash / nonsense tokens before an API call. */
function looksLikeGibberish(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  if (!t) return true;
  const words = t.match(/[a-z0-9']+/g) ?? [];
  if (!words.length) return true;
  const junk = new Set(["asdf", "qwerty", "test", "lol", "ok", "abc", "blah", "foo", "bar", "xxx", "zzz", "idk"]);
  if (words.every((w) => junk.has(w) || w.length <= 2)) return true;

  let suspicious = 0;
  for (const w of words) {
    if (w.length < 4) continue;
    const vowels = (w.match(/[aeiou]/g) ?? []).length;
    const vRatio = vowels / w.length;
    if (vRatio < 0.22) suspicious += 1;
    if (/[bcdfghjklmnpqrstvwxyz]{4,}/.test(w)) suspicious += 1;
    if (/(.)\1{3,}/.test(w)) suspicious += 1;
    if (/(xq|qx|zx|xz|qj|jq|vx|jx|kx|zq|wz|vb)/.test(w) && vRatio < 0.35) suspicious += 1;
  }
  const longWords = words.filter((w) => w.length >= 5);
  if (longWords.length && suspicious >= Math.max(1, longWords.length)) return true;
  if (longWords.length >= 2 && suspicious >= 2) return true;
  return false;
}

/** Block obvious junk before we spend an LLM call. */
function validateDrillAnswer(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 12) return "A bit more detail. Aim for at least one full sentence.";
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 3) return "Use at least three words so your answer is concrete.";
  if (looksLikeGibberish(t)) {
    return "That doesn’t look like a real answer. Try describing the buyer outcome.";
  }
  const compact = t.replace(/\s/g, "");
  if (compact.length >= 8 && /^(.)\1+$/.test(compact)) {
    return "That doesn’t look like a real answer. Try describing the buyer outcome.";
  }
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.45) return "Use mostly words (not symbols or numbers only).";
  const w0 = (words[0] ?? "").toLowerCase();
  if (words.length <= 3 && /^(asdf|qwerty|test|lol|ok|yes|no|idk|abc|blah)$/i.test(w0)) {
    return "Share a serious answer tied to what your buyers care about.";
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
  if (looksLikeGibberish(t)) {
    return "That looks like random characters. Name a real product feature.";
  }
  const letters = (t.match(/[a-z]/gi) ?? []).length;
  if (letters / t.length < 0.5) return "Use letters, not just symbols or numbers.";
  const w0 = words[0]!.toLowerCase();
  if (/^(asdf|qwerty|test|lol|ok|abc|blah|foo|bar)$/i.test(w0) && words.length < 3) {
    return "Name something you actually sell.";
  }
  return null;
}

export function SoWhatMachine({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  showActivityPill = true,
  variant = "learner",
}: SoWhatMachineProps) {
  void showActivityPill;
  const { featurePrompt, soWhatPrompts } = screen.payload;
  const prompts = (soWhatPrompts as [string, string, string]) ?? [
    "So what does that mean for the buyer?",
    "So what happens if they don't have that?",
    "So what's the one outcome they care about?",
  ];
  const compact = variant === "admin";

  const [feature, setFeature] = useState("");
  const [phase, setPhase] = useState<"feature" | "so_what">("feature");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [reply, setReply] = useState("");
  const [showTypingForStep, setShowTypingForStep] = useState<number | null>(null);
  const [featureHint, setFeatureHint] = useState<string | null>(null);
  const [replyHint, setReplyHint] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [coachNotes, setCoachNotes] = useState<string[]>([]);

  const payloadKey = `${featurePrompt ?? ""}|${prompts.join("|")}`;
  useEffect(() => {
    setFeature("");
    setPhase("feature");
    setStep(0);
    setAnswers([]);
    setReply("");
    setShowTypingForStep(null);
    setFeatureHint(null);
    setReplyHint(null);
    setGrading(false);
    setCoachNotes([]);
  }, [payloadKey]);

  const featureErr = feature.trim().length >= 2 ? validateFeatureLine(feature) : null;
  const canStart = feature.trim().length >= 2 && !featureErr && !grading;
  const replyErr = reply.trim().length >= 1 ? validateDrillAnswer(reply) : null;
  const canReply = Boolean(reply.trim()) && !replyErr && !grading;
  const submitted = phase === "so_what";
  const done = answers.length === 3;

  async function handleStart() {
    const fe = validateFeatureLine(feature);
    if (fe) {
      setFeatureHint(fe);
      return;
    }
    if (!canStart) return;
    setFeatureHint(null);
    setGrading(true);
    try {
      const res = await authFetch<GradeResult>("/api/hatch/learn/activities/so-what/grade", {
        method: "POST",
        body: JSON.stringify({
          phase: "feature",
          feature: feature.trim(),
          level: 0,
          prompt: "",
          answer: "",
          previous_answers: [],
        }),
      });

      if (res.error || !res.data) {
        setFeatureHint(friendlyGradeError(res.error, "feature"));
        return;
      }

      const grade = res.data;
      if (!grade.passed) {
        setFeatureHint(formatCoachHint(grade.feedback, grade.tip, FEATURE_COACH_HINT));
        onWrong?.();
        return;
      }

      onCorrect?.();
      setPhase("so_what");
      setStep(0);
      setAnswers([]);
      setCoachNotes([]);
      setReply("");
    } finally {
      setGrading(false);
    }
  }

  async function handleReply() {
    const err = validateDrillAnswer(reply);
    if (err) {
      setReplyHint(err);
      return;
    }
    setReplyHint(null);
    if (!canReply) return;

    const answerText = reply.trim();
    setGrading(true);
    try {
      const res = await authFetch<GradeResult>("/api/hatch/learn/activities/so-what/grade", {
        method: "POST",
        body: JSON.stringify({
          phase: "ladder",
          feature: feature.trim(),
          level: step,
          prompt: prompts[step] ?? "",
          answer: answerText,
          previous_answers: answers,
        }),
      });

      if (res.error || !res.data) {
        setReplyHint(friendlyGradeError(res.error, "ladder"));
        return;
      }

      const grade = res.data;

      if (!grade.passed) {
        setReplyHint(formatCoachHint(grade.feedback, grade.tip, ANSWER_COACH_HINT));
        onWrong?.();
        return;
      }

      const note = grade.feedback?.trim() || "Nice. That lands.";
      const nextAnswers = [...answers, answerText];
      const nextNotes = [...coachNotes, note];
      setAnswers(nextAnswers);
      setCoachNotes(nextNotes);
      setReply("");
      setReplyHint(null);
      onCorrect?.();

      if (nextAnswers.length === 3) {
        onComplete();
      } else {
        setStep((s) => s + 1);
      }
    } finally {
      setGrading(false);
    }
  }

  function onKey(e: React.KeyboardEvent, fn: () => void | Promise<void>) {
    if (e.key === "Enter" && !grading) void fn();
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
        overflow: compact ? "visible" : "hidden",
      }}
    >
      <div style={{ flex: 1, overflowY: "auto", padding: compact ? "8px 4px 16px" : "64px 24px 100px", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{
          width: "100%",
          maxWidth: 640,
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
            {featurePrompt ?? "Type one feature of your product. Your coach will push you 3 levels deeper. By the end you'll have the real reason someone buys."}
          </p>
          <p style={{ fontFamily: fontApp, fontSize: "0.78rem", color: "hsl(var(--muted-foreground) / 0.9)", lineHeight: 1.5, marginTop: -8, marginBottom: 16 }}>
            Your feature and each answer are checked against Company Information: ICP, pains, and value props. Gibberish and generic talk won’t pass.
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

        {!submitted && (
          <div style={{ width: "100%", maxWidth: 640 }}>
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
                onClick={() => void handleStart()}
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
                {grading && !submitted ? "…" : "→"}
              </motion.button>
            </div>
            {featureHint && (
              <div
                style={{
                  marginTop: 10,
                  borderRadius: 10,
                  border: "1px solid hsl(var(--warning) / 0.35)",
                  background: "hsl(var(--warning) / 0.1)",
                  padding: "10px 12px",
                }}
              >
                <p style={{ margin: 0, fontFamily: fontApp, fontSize: "0.8rem", lineHeight: 1.5, color: "hsl(var(--foreground))", whiteSpace: "pre-wrap" }}>
                  {featureHint}
                </p>
              </div>
            )}
            {grading && !submitted ? (
              <p style={{ marginTop: 10, fontFamily: fontApp, fontSize: "0.75rem", color: "hsl(var(--muted-foreground))" }}>
                Checking against Company Information…
              </p>
            ) : null}
          </div>
        )}

        <div style={{ width: "100%", maxWidth: 640, display: "flex", flexDirection: "column", gap: 20, marginTop: 24 }}>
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
                  const isTyping = showTypingForStep === i || (isCurrent && grading);
                  if (!show) return null;
                  return (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      <ChatRow align="left" wide>
                        {isTyping && !answered ? (
                          <SoWhatCoachBubble
                            level={i + 1}
                            pill={LADDER_LEVELS[i].pill}
                            typing
                            typingLabel={grading ? "Checking against Company Information…" : undefined}
                          />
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
                                      disabled={grading}
                                      onChange={(e) => {
                                        setReply(e.target.value);
                                        setReplyHint(null);
                                      }}
                                      onKeyDown={(e) => onKey(e, () => void handleReply())}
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
                                        opacity: grading ? 0.7 : 1,
                                      }}
                                    />
                                    <motion.button
                                      onClick={() => void handleReply()}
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
                                      {grading ? "…" : "→"}
                                    </motion.button>
                                  </div>
                                ) : null
                              }
                            />
                            {isCurrent && !answered && replyHint && (
                              <div
                                style={{
                                  marginTop: 10,
                                  borderRadius: 10,
                                  border: "1px solid hsl(var(--warning) / 0.35)",
                                  background: "hsl(var(--warning) / 0.1)",
                                  padding: "10px 12px",
                                }}
                              >
                                <p
                                  style={{
                                    margin: 0,
                                    fontFamily: fontApp,
                                    fontSize: "0.8rem",
                                    lineHeight: 1.5,
                                    color: "hsl(var(--foreground))",
                                    whiteSpace: "pre-wrap",
                                  }}
                                >
                                  {replyHint}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </ChatRow>
                      {answered && (
                        <>
                          <ChatRow align="right">
                            <ChatBubble type="user" text={answers[i]} />
                          </ChatRow>
                          {coachNotes[i] ? (
                            <ChatRow align="left" wide>
                              <SoWhatCoachBubble
                                level={i + 1}
                                pill="DNA CHECK"
                                text={coachNotes[i]}
                              />
                            </ChatRow>
                          ) : null}
                        </>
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
                          Value prop found. DNA aligned!
                        </span>
                      </motion.div>
                    </ChatRow>
                    <ChatRow align="left" wide>
                      <SoWhatCoachBubble
                        level={3}
                        pill="CORE"
                        text="That's it. This is what your buyer actually cares about, grounded in your Company Information. Lead with this on every call."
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
  typingLabel,
  final = false,
}: {
  level: number;
  pill: string;
  text?: string;
  replySlot?: React.ReactNode;
  typing?: boolean;
  typingLabel?: string;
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
        <div>
          <TypingDots />
          {typingLabel ? (
            <p
              style={{
                margin: "4px 0 0",
                fontFamily: fontApp,
                fontSize: "0.75rem",
                color: "hsl(var(--muted-foreground))",
              }}
            >
              {typingLabel}
            </p>
          ) : null}
        </div>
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
  void type;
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
