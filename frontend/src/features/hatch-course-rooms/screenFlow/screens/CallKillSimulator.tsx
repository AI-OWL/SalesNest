"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Phone } from "lucide-react";
import type { CallKillScreen, CallKillChoice } from "../screenFlowTypes";

export interface CallKillSimulatorProps {
  screen: CallKillScreen;
  onComplete: () => void;
  onWrong?: () => void;
  onCorrect?: () => void;
  /** When false, hide the red ACTIVITY pill in the header (used in admin preview). */
  showActivityPill?: boolean;
  variant?: "learner" | "admin";
}

type Message = { type: "prospect" | "me"; text: string };
type Step = { prospect: string; choices: CallKillChoice[] };
type ViewPhase = "brief" | "live";
type CallPhase = "active" | "dead" | "won";

const fontApp = "var(--font-app)";
const CHAT_HEIGHT = 300;
const CHOICES_PANEL_HEIGHT = 260;

function buildScript(payload: CallKillScreen["payload"]): Step[] {
  const { steps, script } = payload;
  if (script?.length) return script;
  if (!steps?.length) return [];
  return steps.map((s) => ({
    prospect: s.prospectMessage,
    choices: s.choices.map((text, i) => ({
      text,
      correct: i === s.correctIndex,
      why: s.wrongMessage,
    })),
  }));
}

export function CallKillSimulator({
  screen,
  onComplete,
  onWrong,
  onCorrect,
  showActivityPill = true,
  variant = "learner",
}: CallKillSimulatorProps) {
  const payload = screen.payload;
  const script = useMemo(() => buildScript(payload), [payload]);

  const contactName    = payload.contactName    ?? "Sarah K.";
  const contactTitle   = payload.contactTitle   ?? "VP of Sales";
  const contactCompany = payload.contactCompany ?? "Momentum Corp";
  const contactAvatar  = payload.contactAvatar  ?? "👩‍💼";
  const successMessage = payload.successMessage ?? "Meeting booked!";
  const isAdmin = variant === "admin";
  const firstLine = script[0]?.prospect;

  const [viewPhase,     setViewPhase]     = useState<ViewPhase>(isAdmin ? "live" : "brief");
  const [messages,      setMessages]      = useState<Message[]>(
    isAdmin && firstLine ? [{ type: "prospect", text: firstLine }] : [],
  );
  const [stepIndex,     setStepIndex]     = useState(0);
  const [callPhase,     setCallPhase]     = useState<CallPhase>("active");
  const [deadReason,    setDeadReason]    = useState("");
  const [seconds,       setSeconds]       = useState(0);
  const [choicesVisible,setChoicesVisible]= useState(isAdmin);

  const chatRef     = useRef<HTMLDivElement>(null);
  const timerRef    = useRef<ReturnType<typeof setInterval>|null>(null);

  const currentStep = script[stepIndex];
  const choices     = currentStep?.choices ?? [];

  useEffect(() => () => stopTimer(), []);

  // Scroll to bottom
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  function stopTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  function startCall() {
    stopTimer();
    setViewPhase("live");
    setMessages([{ type: "prospect", text: script[0].prospect }]);
    setStepIndex(0);
    setCallPhase("active");
    setDeadReason("");
    setSeconds(0);
    setChoicesVisible(true);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }

  function pickChoice(choice: CallKillChoice) {
    setChoicesVisible(false);
    setMessages((prev) => [...prev, { type: "me", text: choice.text }]);

    if (!choice.correct) {
      stopTimer();
      onWrong?.();
      setTimeout(() => { setDeadReason(choice.why ?? "Call ended."); setCallPhase("dead"); }, 400);
      return;
    }

    onCorrect?.();
    const next = stepIndex + 1;
    if (next >= script.length) {
      stopTimer();
      setTimeout(() => { setCallPhase("won"); onComplete(); }, 400);
      return;
    }

    setStepIndex(next);
    setTimeout(() => {
      setMessages((prev) => [...prev, { type: "prospect", text: script[next].prospect }]);
      setChoicesVisible(true);
    }, 600);
  }

  function retry() {
    startCall();
  }

  const timerStr   = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const contactLine = [contactName, contactTitle, contactCompany].filter(Boolean).join(" · ");

  const howItWorks = [
    {
      title: "Listen to the prospect",
      detail: "Read each message before you choose a reply.",
    },
    {
      title: "Choose your response",
      detail: "Pick the reply that keeps the conversation moving forward.",
    },
    {
      title: "Learn from mistakes",
      detail: "If the call ends, review why and try again.",
    },
  ];

  if (script.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: fontApp, color: "hsl(var(--muted-foreground))" }}>No call script configured.</p>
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
              <Phone size={20} style={{ color: "var(--blue)" }} />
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
                Live call practice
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
                Call Kill Simulator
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
              You&apos;re on a live call with {contactName}
              {contactTitle ? `, ${contactTitle}` : ""}. Each response determines whether
              the conversation continues.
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
              Choose carefully — one weak reply ends the call, with a clear explanation of
              what went wrong.
            </p>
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
          onClick={startCall}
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
          Begin call
        </motion.button>
      </motion.div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "32px 20px 32px",
        width: "100%",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 580,
          background: "var(--s1)",
          borderRadius: 14,
          boxShadow: "0 18px 40px hsl(var(--foreground)/0.08)",
          display: "flex",
          flexDirection: "column",
          minHeight: 640,
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "var(--s2)", borderBottom: "1px solid var(--line2)", borderRadius: "14px 14px 0 0" }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: "var(--s1)", border: "1px solid var(--line2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1rem", flexShrink: 0 }}>
            {contactAvatar}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.95rem", color: "hsl(var(--foreground))", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {contactLine}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: callPhase === "dead" ? "hsl(var(--destructive))" : callPhase === "won" ? "hsl(var(--success))" : "var(--blue)", flexShrink: 0 }} />
              {callPhase === "dead" ? "Call ended" : callPhase === "won" ? "Meeting booked" : "On a call"}
            </div>
          </div>
          <span style={{ fontFamily: fontApp, fontSize: "0.85rem", fontWeight: 600, color: "hsl(var(--muted-foreground))", fontVariantNumeric: "tabular-nums" }}>
            {timerStr}
          </span>
        </div>

        {/* Chat — scrollable, fixed height */}
        <div
          ref={chatRef}
          style={{
            height: CHAT_HEIGHT,
            minHeight: CHAT_HEIGHT,
            maxHeight: CHAT_HEIGHT,
            flexShrink: 0,
            overflowY: "auto",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 10,
            background: "var(--s1)",
            borderBottom: "1px solid var(--line2)",
          }}
        >
          <AnimatePresence initial={false}>
            {messages.map((msg, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
                style={{ maxWidth: "85%", padding: "12px 14px", fontFamily: fontApp, fontSize: "0.88rem", lineHeight: 1.5, borderRadius: 12, alignSelf: msg.type === "me" ? "flex-end" : "flex-start", background: msg.type === "me" ? "color-mix(in oklab, var(--blue) 10%, var(--s1))" : "var(--s2)", border: "1px solid var(--line2)", borderRight: msg.type === "me" ? "2px solid var(--blue)" : undefined, borderLeft: msg.type === "prospect" ? "2px solid var(--line2)" : undefined, color: "hsl(var(--foreground))" }}>
                {msg.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Choices — fixed height panel */}
        {callPhase === "active" && (
          <div
            style={{
              height: CHOICES_PANEL_HEIGHT,
              minHeight: CHOICES_PANEL_HEIGHT,
              maxHeight: CHOICES_PANEL_HEIGHT,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              padding: "14px 16px 16px",
              background: "var(--s2)",
              borderBottom: "1px solid var(--line2)",
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                fontFamily: fontApp,
                fontSize: "0.7rem",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "hsl(var(--muted-foreground))",
                marginBottom: 10,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              Pick a response
            </div>
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              {choicesVisible && choices.length > 0 ? (
                choices.map((ch, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => pickChoice(ch)}
                    style={{
                      width: "100%",
                      padding: "12px 16px",
                      fontFamily: fontApp,
                      fontSize: "0.86rem",
                      lineHeight: 1.5,
                      textAlign: "left",
                      color: "hsl(var(--foreground))",
                      background: "var(--s1)",
                      border: "1px solid var(--line2)",
                      borderRadius: 10,
                      cursor: "pointer",
                      outline: "none",
                      transition: "background 0.15s, border-color 0.15s",
                      flexShrink: 0,
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "color-mix(in oklab, var(--blue) 8%, var(--s1))";
                      e.currentTarget.style.borderColor = "var(--bb)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "var(--s1)";
                      e.currentTarget.style.borderColor = "var(--line2)";
                    }}
                  >
                    {ch.text}
                  </button>
                ))
              ) : (
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: fontApp,
                    fontSize: "0.82rem",
                    color: "hsl(var(--muted-foreground))",
                  }}
                >
                  Waiting for reply…
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dead */}
        {callPhase === "dead" && (
          <div style={{ padding: "20px 18px", background: "hsl(var(--destructive)/0.08)", borderTop: "1px solid hsl(var(--destructive)/0.3)", borderRadius: "0 0 14px 14px", textAlign: "center" }}>
            <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1rem", letterSpacing: "0.05em", color: "hsl(var(--destructive))", marginBottom: 8 }}>
              📵 Call terminated
            </div>
            <p style={{ fontFamily: fontApp, fontSize: "0.84rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.6, marginBottom: 16 }}>{deadReason}</p>
            <button type="button" onClick={retry}
              style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.82rem", padding: "10px 24px", background: "hsl(var(--destructive))", color: "hsl(var(--destructive-foreground))", border: "1px solid hsl(var(--destructive)/0.45)", borderRadius: 8, cursor: "pointer", outline: "none" }}>
              Try again
            </button>
          </div>
        )}

        {/* Won */}
        {callPhase === "won" && (
          <div style={{ padding: "20px 18px", background: "hsl(var(--success)/0.08)", borderTop: "1px solid hsl(var(--success)/0.3)", borderRadius: "0 0 14px 14px", textAlign: "center" }}>
            <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1rem", letterSpacing: "0.05em", color: "hsl(var(--success))", marginBottom: 4 }}>
              🎉 {successMessage}
            </div>
            <div style={{ fontFamily: fontApp, fontSize: "0.8rem", color: "hsl(var(--muted-foreground))" }}>Call complete — well handled.</div>
          </div>
        )}
      </div>
    </div>
  );
}
