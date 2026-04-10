"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { arenaMentorChat } from "@/features/hatch-learning/api";

// ── Types ─────────────────────────────────────────────────────────────────────
export interface TranscriptLine {
  id: number;
  speaker: "you" | "prospect";
  text: string;
  annotation?: {
    type: "win" | "miss";
    text: string;
  };
}

export interface ArenaMentorDebriefProps {
  screen: {
    payload: {
      stageTitle?: string;
      debrief?: string;
      prospectName?: string;
      prospectRole?: string;
      prospectCompany?: string;
      transcript?: TranscriptLine[];
      coachOpener?: string;
      mentorFollowUpPrompt?: string;
      quickQuestions?: string[];
      coachResponses?: Record<string, string>;
      isLastStage?: boolean;
    };
  };
  onGoAgain: () => void;
  onNext: () => void;
  moduleId: string;
}

export function ArenaMentor({
  screen,
  moduleId,
  onComplete,
}: {
  screen: { payload: ArenaMentorDebriefProps["screen"]["payload"] };
  moduleId: string;
  onComplete: () => void;
}) {
  return (
    <ArenaMentorDebrief
      screen={screen as ArenaMentorDebriefProps["screen"]}
      moduleId={moduleId}
      onGoAgain={onComplete}
      onNext={onComplete}
    />
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export function ArenaMentorDebrief({
  screen,
  onGoAgain,
  onNext,
  moduleId,
}: ArenaMentorDebriefProps) {
  const p = screen?.payload ?? {};
  const stageTitle = p.stageTitle ?? "Stage";
  const prospectName = p.prospectName ?? "Prospect";
  const prospectRole = p.prospectRole ?? "";
  const prospectCompany = p.prospectCompany ?? "";
  const transcript: TranscriptLine[] = Array.isArray(p.transcript) ? p.transcript : [];
  const score = typeof (p as any).score === "number" ? (p as any).score as number : undefined;
  const passed = typeof (p as any).passed === "boolean" ? (p as any).passed as boolean : undefined;
  const coachOpener =
    p.coachOpener ?? p.debrief ?? "Analysis complete. See strengths and gaps above when available.";
  const followUpPrompt =
    p.mentorFollowUpPrompt ??
    "Is there anything else you want to cover about this call? Ask below, or use Continue when you're ready to move on.";
  const quickQuestions: string[] = Array.isArray(p.quickQuestions)
    ? p.quickQuestions
    : ["I'm good — ready to continue", "One thing to fix next time", "Hardest moment — what should I have said?"];
  const coachResponses: Record<string, string> = p.coachResponses && typeof p.coachResponses === "object" ? p.coachResponses : {};

  const CONTINUE_PHRASE = "I'm good — ready to continue";

  // ── State ──
  const [chatMessages, setChatMessages] = useState<{ role: "coach" | "you"; text: string }[]>([]);
  const [inputVal, setInputVal] = useState("");
  const [mentorTyping, setMentorTyping] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setChatMessages([
      { role: "coach", text: coachOpener },
      { role: "coach", text: followUpPrompt },
    ]);
  }, [coachOpener, followUpPrompt]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, mentorTyping]);

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;
    const trimmed = text.trim();
    if (mentorTyping && trimmed !== CONTINUE_PHRASE) return;

    setInputVal("");
    setChatError(null);
    setChatMessages((prev) => [...prev, { role: "you", text }]);

    if (trimmed === CONTINUE_PHRASE) {
      setMentorTyping(false);
      setChatMessages((prev) => [
        ...prev,
        {
          role: "coach",
          text: "Perfect — you've got the debrief above. Use the Continue button below when you're ready to move on.",
        },
      ]);
      return;
    }

    setMentorTyping(true);
    try {
      const result = await arenaMentorChat(moduleId, text);
      if (result.error || !result.data) {
        setChatError(result.error ?? "Mentor is unavailable right now.");
      } else {
        const answer =
          result.data.answer ||
          coachResponses[text] ||
          "Focus on one behavior change next attempt — tie it to something specific they said on the call.";
        setChatMessages((prev) => [...prev, { role: "coach", text: answer }]);
      }
    } catch {
      setChatError("Mentor is unavailable right now.");
    } finally {
      setMentorTyping(false);
    }
  };

  return (
    <div
      className="relative flex items-center justify-center w-full p-6"
      style={{ fontFamily: "var(--font-app)", color: "hsl(var(--foreground))" }}
    >
      {/* Immersive ambient background — matches brief/call */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 90% 60% at 50% 110%, hsl(var(--hatch-flow-accent) / 0.06) 0%, transparent 50%),
            radial-gradient(ellipse 70% 50% at 50% -10%, hsl(var(--hatch-flow-accent) / 0.04) 0%, transparent 45%),
            hsl(var(--background))
          `,
        }}
      />
      <div className="relative z-10 grid grid-cols-[340px_1fr] gap-5 w-full max-w-[1100px] h-[560px]">
        {/* ── LEFT: Call transcript — glass ── */}
        <div className="flex flex-col h-full min-h-0 bg-card/50 backdrop-blur-md border border-border/50 p-6 overflow-y-auto rounded-2xl custom-scrollbar shadow-sm">
          <div className="text-[10px] font-black tracking-widest text-hatchFlow-accent uppercase mb-2">
            Call transcript
          </div>
          <div className="text-sm font-semibold text-foreground mb-1">{prospectName}</div>
          {(prospectRole || prospectCompany) && (
            <div className="text-xs text-muted-foreground mb-6">{[prospectRole, prospectCompany].filter(Boolean).join(" · ")}</div>
          )}

          <div className="space-y-4">
            {transcript.map((line) => (
              <div
                key={line.id}
                className={cn(
                  "p-4 bg-muted/50 text-[13px] leading-relaxed border-l-[3px] rounded-r transition-all",
                  line.annotation?.type === "win" ? "border-success bg-success/5" : line.annotation?.type === "miss" ? "border-destructive bg-destructive/5" : "border-border"
                )}
              >
                <div className="font-bold text-[10px] mb-1 text-muted-foreground uppercase">
                  {line.annotation?.type === "win" ? "Win" : line.annotation?.type === "miss" ? "Miss" : "Log"}
                </div>
                <p className="text-foreground/90 mb-2">"{line.text}"</p>
                {line.annotation && (
                  <p className={cn("text-[11px] font-bold", line.annotation.type === "win" ? "text-success" : "text-destructive")}>
                    {line.annotation.text}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ── RIGHT: AI Mentor chat — glass ── */}
        <div className="flex flex-col h-full min-h-0 p-6 bg-card/40 backdrop-blur-md border border-border/50 relative rounded-2xl shadow-sm">
          <div className="flex items-center gap-4 mb-8">
            <motion.div
              animate={{ scale: [1, 1.05, 1], opacity: [0.9, 1, 0.9] }}
              transition={{ duration: 3, repeat: Infinity }}
              className="w-12 h-12 rounded-full bg-hatchFlow-accent/15 backdrop-blur-sm border border-hatchFlow-accent/40 flex items-center justify-center text-2xl shadow-lg"
            >
              🧠
            </motion.div>
            <div>
              <h2 className="text-xl font-bold m-0 leading-tight text-foreground">AI Mentor · {stageTitle}</h2>
              {typeof score === "number" && (
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest",
                      passed ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
                    )}
                  >
                    {passed ? "Passed" : "Needs work"}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {Math.round(score)} / 100
                  </span>
                </div>
              )}
              <span className="text-[9px] tracking-widest text-hatchFlow-accent font-black uppercase">
                Debrief first · optional follow-ups
              </span>
            </div>
          </div>

          <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto space-y-5 mb-8 pr-2 custom-scrollbar">
            {chatMessages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "max-w-[80%] p-4 text-sm leading-relaxed rounded-lg whitespace-pre-wrap",
                  msg.role === "coach"
                    ? "bg-hatchFlow-accent/10 border border-hatchFlow-accent/30 border-l-4 self-start text-foreground"
                    : "bg-muted/50 border border-border self-end text-foreground"
                )}
              >
                {msg.text}
              </motion.div>
            ))}
            {mentorTyping && (
              <div className="flex gap-1 p-4 bg-hatchFlow-accent/10 border-l-4 border-hatchFlow-accent w-20 justify-center rounded-r">
                <span className="animate-bounce text-hatchFlow-accent">.</span>
                <span className="animate-bounce text-hatchFlow-accent [animation-delay:0.2s]">.</span>
                <span className="animate-bounce text-hatchFlow-accent [animation-delay:0.4s]">.</span>
              </div>
            )}
          </div>

          <div className="flex gap-2.5 mb-5 flex-wrap">
            {quickQuestions.map((q, i) => (
              <button
                key={i}
                onClick={() => sendMessage(q)}
                className="bg-muted/60 border border-border px-3 py-1.5 rounded-full text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-all font-medium"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="bg-card/60 backdrop-blur-sm border border-border/60 p-4 rounded-xl flex items-center gap-4">
            <span className="text-hatchFlow-accent font-black text-lg">{">"}</span>
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage(inputVal)}
              placeholder="Optional follow-up on this call…"
              className="flex-1 bg-transparent border-none text-foreground text-sm outline-none placeholder:text-muted-foreground"
            />
            <button
              onClick={() => sendMessage(inputVal)}
              className="bg-hatchFlow-accent text-hatchFlow-foreground px-5 py-2.5 font-black text-[10px] uppercase rounded-lg hover:opacity-90 transition-all"
            >
              Send
            </button>
          </div>
        </div>
      </div>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: hsl(var(--hatch-flow-accent) / 0.2);
          border-radius: 10px;
        }
        .custom-scrollbar {
          scrollbar-width: thin;
          scrollbar-color: hsl(var(--hatch-flow-accent) / 0.2) transparent;
        }
      `}</style>
    </div>
  );
}