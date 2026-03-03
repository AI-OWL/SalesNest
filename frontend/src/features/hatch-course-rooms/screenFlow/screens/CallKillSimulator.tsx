"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { CallKillScreen, CallKillChoice } from "../screenFlowTypes";

export interface CallKillSimulatorProps {
  screen: CallKillScreen;
  onComplete: () => void;
  onWrong?: () => void;
}

type Message = { type: "prospect" | "me"; text: string };
type Step = { prospect: string; choices: CallKillChoice[] };

const fontApp = "var(--font-app)";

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

export function CallKillSimulator({ screen, onComplete, onWrong }: CallKillSimulatorProps) {
  const payload = screen.payload;
  const script = useMemo(() => buildScript(payload), [screen]);

  const contactName    = payload.contactName    ?? "Sarah K.";
  const contactTitle   = payload.contactTitle   ?? "VP of Sales";
  const contactCompany = payload.contactCompany ?? "Momentum Corp";
  const contactAvatar  = payload.contactAvatar  ?? "👩‍💼";
  const successMessage = payload.successMessage ?? "Meeting booked!";

  const [messages,      setMessages]      = useState<Message[]>([]);
  const [stepIndex,     setStepIndex]     = useState(0);
  const [phase,         setPhase]         = useState<"active"|"dead"|"won">("active");
  const [deadReason,    setDeadReason]    = useState("");
  const [seconds,       setSeconds]       = useState(0);
  const [choicesVisible,setChoicesVisible]= useState(false);

  const initialized = useRef(false);
  const chatRef     = useRef<HTMLDivElement>(null);
  const timerRef    = useRef<ReturnType<typeof setInterval>|null>(null);

  const currentStep = script[stepIndex];
  const choices     = currentStep?.choices ?? [];

  // Timer
  useEffect(() => {
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  // Boot — show first message immediately, no timeouts
  useEffect(() => {
    if (initialized.current || script.length === 0) return;
    initialized.current = true;
    setMessages([{ type: "prospect", text: script[0].prospect }]);
    setChoicesVisible(true);
  }, [script]);

  // Scroll to bottom
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  function stopTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  function pickChoice(choice: CallKillChoice) {
    setChoicesVisible(false);
    setMessages((prev) => [...prev, { type: "me", text: choice.text }]);

    if (!choice.correct) {
      stopTimer();
      onWrong?.();
      setTimeout(() => { setDeadReason(choice.why ?? "Call ended."); setPhase("dead"); }, 400);
      return;
    }

    const next = stepIndex + 1;
    if (next >= script.length) {
      stopTimer();
      setTimeout(() => { setPhase("won"); onComplete(); }, 400);
      return;
    }

    setStepIndex(next);
    setTimeout(() => {
      setMessages((prev) => [...prev, { type: "prospect", text: script[next].prospect }]);
      setChoicesVisible(true);
    }, 600);
  }

  function retry() {
    stopTimer();
    initialized.current = true;
    setMessages([{ type: "prospect", text: script[0].prospect }]);
    setStepIndex(0);
    setPhase("active");
    setDeadReason("");
    setSeconds(0);
    setChoicesVisible(true);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }

  const timerStr   = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const contactLine = [contactName, contactTitle, contactCompany].filter(Boolean).join(" — ");

  if (script.length === 0) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ fontFamily: fontApp, color: "hsl(var(--muted-foreground))" }}>No call script configured.</p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "32px 20px 32px", width: "100%" }}>

      {/* Briefing card */}
      <div style={{ width: "100%", maxWidth: 560, background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, padding: "20px 24px", marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ background: "hsl(var(--destructive))", color: "hsl(var(--destructive-foreground))", fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.1em", padding: "4px 10px", borderRadius: 6, fontFamily: fontApp }}>
            ACTIVITY
          </span>
          <h2 style={{ margin: 0, fontFamily: fontApp, fontWeight: 800, fontSize: "1.2rem", color: "hsl(var(--foreground))" }}>
            Call Kill Simulator
          </h2>
        </div>
        <p style={{ margin: "0 0 16px", fontFamily: fontApp, fontSize: "0.9rem", color: "hsl(var(--foreground)/0.9)", lineHeight: 1.55 }}>
          You&apos;re on a live call with {contactName}, {contactTitle}. Pick the wrong response and the call dies — with a specific explanation why.
        </p>
        <div style={{ fontFamily: fontApp, fontSize: "0.7rem", letterSpacing: "0.08em", textTransform: "uppercase", color: "hsl(var(--muted-foreground))", marginBottom: 8 }}>How it works</div>
        {["Read what the prospect says, then pick your response.", "Wrong choice = call ends. Right choice = call continues.", "Retry as many times as you need."].map((t, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 4 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "hsl(var(--destructive))", flexShrink: 0, marginTop: "0.45em" }} />
            <span style={{ fontFamily: fontApp, fontSize: "0.85rem", color: "hsl(var(--foreground)/0.88)", lineHeight: 1.6 }}>{t}</span>
          </div>
        ))}
      </div>

      {/* Call card — NO overflow hidden, height is auto */}
      <div style={{ width: "100%", maxWidth: 560, background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12 }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "hsl(var(--muted)/0.5)", borderBottom: "1px solid hsl(var(--border))", borderRadius: "12px 12px 0 0" }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: "hsl(var(--muted))", border: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1rem", flexShrink: 0 }}>
            {contactAvatar}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.95rem", color: "hsl(var(--foreground))", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {contactLine}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontFamily: fontApp, fontSize: "0.72rem", color: "hsl(var(--muted-foreground))" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: phase === "dead" ? "hsl(var(--destructive))" : phase === "won" ? "hsl(var(--success))" : "hsl(var(--accent))", flexShrink: 0 }} />
              {phase === "dead" ? "Call ended" : phase === "won" ? "Meeting booked" : "On a call"}
            </div>
          </div>
          <span style={{ fontFamily: fontApp, fontSize: "0.85rem", fontWeight: 600, color: "hsl(var(--muted-foreground))", fontVariantNumeric: "tabular-nums" }}>
            {timerStr}
          </span>
        </div>

        {/* Chat — scrollable, fixed height */}
        <div ref={chatRef} style={{ height: 180, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10, background: "hsl(var(--card))", borderBottom: "1px solid hsl(var(--border))" }}>
          <AnimatePresence initial={false}>
            {messages.map((msg, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
                style={{ maxWidth: "85%", padding: "12px 14px", fontFamily: fontApp, fontSize: "0.88rem", lineHeight: 1.5, borderRadius: 12, alignSelf: msg.type === "me" ? "flex-end" : "flex-start", background: msg.type === "me" ? "hsl(var(--primary)/0.1)" : "hsl(var(--muted))", border: "1px solid hsl(var(--border))", borderRight: msg.type === "me" ? "2px solid hsl(var(--primary))" : undefined, borderLeft: msg.type === "prospect" ? "2px solid hsl(var(--muted-foreground)/0.4)" : undefined, color: "hsl(var(--foreground))" }}>
                {msg.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Choices — stacked below chat, full height, no clipping */}
        {phase === "active" && choicesVisible && choices.length > 0 && (
          <div style={{ padding: 16, background: "hsl(var(--muted)/0.3)", borderBottom: "1px solid hsl(var(--border))" }}>
            <div style={{ fontFamily: fontApp, fontSize: "0.7rem", letterSpacing: "0.08em", textTransform: "uppercase", color: "hsl(var(--muted-foreground))", marginBottom: 10, fontWeight: 700 }}>
              Pick a response
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {choices.map((ch, i) => (
                <button key={i} type="button" onClick={() => pickChoice(ch)}
                  style={{ width: "100%", padding: "12px 16px", fontFamily: fontApp, fontSize: "0.86rem", lineHeight: 1.5, textAlign: "left", color: "hsl(var(--foreground))", background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, cursor: "pointer", outline: "none", transition: "background 0.15s, border-color 0.15s" }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "hsl(var(--muted)/0.6)"; e.currentTarget.style.borderColor = "hsl(var(--foreground)/0.2)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "hsl(var(--card))"; e.currentTarget.style.borderColor = "hsl(var(--border))"; }}>
                  {ch.text}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Dead */}
        {phase === "dead" && (
          <div style={{ padding: "20px 18px", background: "hsl(var(--destructive)/0.08)", borderTop: "1px solid hsl(var(--destructive)/0.3)", borderRadius: "0 0 12px 12px", textAlign: "center" }}>
            <div style={{ fontFamily: fontApp, fontWeight: 800, fontSize: "1rem", letterSpacing: "0.05em", color: "hsl(var(--destructive))", marginBottom: 8 }}>
              📵 Call terminated
            </div>
            <p style={{ fontFamily: fontApp, fontSize: "0.84rem", color: "hsl(var(--muted-foreground))", lineHeight: 1.6, marginBottom: 16 }}>{deadReason}</p>
            <button type="button" onClick={retry}
              style={{ fontFamily: fontApp, fontWeight: 700, fontSize: "0.82rem", padding: "10px 24px", background: "hsl(var(--destructive))", color: "hsl(var(--destructive-foreground))", border: "none", borderRadius: 8, cursor: "pointer", outline: "none" }}>
              Try again
            </button>
          </div>
        )}

        {/* Won */}
        {phase === "won" && (
          <div style={{ padding: "20px 18px", background: "hsl(var(--success)/0.08)", borderTop: "1px solid hsl(var(--success)/0.3)", borderRadius: "0 0 12px 12px", textAlign: "center" }}>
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