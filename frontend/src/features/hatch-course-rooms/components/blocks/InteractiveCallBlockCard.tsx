"use client";
import { useState, useCallback } from "react";
import { MessageCircle, Phone, User, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InteractiveCallBlock } from "../../types";
import { startInlineCall, completeInlineCall } from "@/features/hatch-learning/api";
import { CallModal } from "@/features/hatch-learning/components/CallModal";

interface InteractiveCallBlockCardProps {
  block: InteractiveCallBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
  /** When set, "Start speaking" uses real voice/backend; otherwise mock-only. */
  moduleId?: string;
} /** Straight red line between You and Prospect. */
function ConnectorLine() {
  return (
    <div className="flex-1 min-w-0 flex items-center px-2 h-px">
      {" "}
      <div className="w-full h-px bg-border" />{" "}
    </div>
  );
}
export function InteractiveCallBlockCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
  moduleId,
}: InteractiveCallBlockCardProps) {
  const [practiceDone, setPracticeDone] = useState(false);
  const [isStartingCall, setIsStartingCall] = useState(false);
  const [callSession, setCallSession] = useState<{
    sessionId: string;
    wsUrl: string;
    personaName: string | null;
    objectives: string[];
  } | null>(null);
  const {
    scenario,
    prospectRole: contentProspectRole,
    prospectFirstLine,
    coachingHints,
    timeLimit: contentTimeLimit,
  } = block.content;
  const yourRole = "Sales rep";
  const prospectRole = contentProspectRole ?? "Prospect";
  const prospectPrompt = prospectFirstLine ?? scenario;
  const timeLimit = contentTimeLimit ?? 30;

  const handleStartSpeaking = useCallback(async () => {
    if (moduleId) {
      setIsStartingCall(true);
      try {
        const result = await startInlineCall(moduleId, block.id);
        const data = result?.data;
        if (data?.training_session_id && data?.ws_url) {
          setCallSession({
            sessionId: String(data.training_session_id),
            wsUrl: data.ws_url,
            personaName: data.persona_name ?? null,
            objectives: data.objectives ?? [],
          });
        } else {
          setPracticeDone(true);
        }
      } finally {
        setIsStartingCall(false);
      }
    } else {
      setPracticeDone(true);
    }
  }, [moduleId, block.id]);

  const handleCallComplete = useCallback(
    (result: { score: number; passed: boolean }) => {
      if (moduleId) {
        completeInlineCall(moduleId, block.id, { score: result.score }).catch(() => {});
      }
      setCallSession(null);
      setPracticeDone(true);
    },
    [moduleId, block.id]
  );

  const handleCallClose = useCallback(() => {
    setCallSession(null);
  }, []);

  return (
    <>
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border w-full",
        "bg-card",
        "shadow-none",
      )}
    >
      {" "}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />{" "}
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        {" "}
        {/* Tag */}{" "}
        <div
          className={cn(
            "inline-flex items-center px-3 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider mb-4",
            darkMode
              ? "border-primary/60 text-primary-foreground "
              : "border-primary/40 text-primary",
          )}
        >
          {" "}
          Roleplay Card{" "}
        </div>{" "}
        {/* Title */}{" "}
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-6">
          {block.title}
        </h1>{" "}
        {/* Participants + waveform */}{" "}
        <div className="flex items-center justify-between gap-4 mb-6">
          {" "}
          <div className="flex flex-col items-center shrink-0">
            {" "}
            <div
              className={cn(
                "w-14 h-14 rounded-full border-2 flex items-center justify-center",
                darkMode
                  ? "bg-primary/20 border-primary text-primary "
                  : "bg-primary/10 border-primary text-primary",
              )}
            >
              {" "}
              <MessageCircle className="w-6 h-6" />{" "}
            </div>{" "}
            <p className="font-bold text-foreground mt-2">You</p>{" "}
            <p className="text-sm text-muted-foreground">{yourRole}</p>{" "}
          </div>{" "}
          <div className="flex-1 min-w-0 flex justify-center">
            {" "}
            <ConnectorLine />{" "}
          </div>{" "}
          <div className="flex flex-col items-center shrink-0">
            {" "}
            <div
              className={cn(
                "w-14 h-14 rounded-full border-2 flex items-center justify-center",
                darkMode
                  ? "bg-primary/20 border-primary text-primary "
                  : "bg-primary/10 border-primary text-primary",
              )}
            >
              {" "}
              <User className="w-6 h-6" />{" "}
            </div>{" "}
            <p className="font-bold text-foreground mt-2">Prospect</p>{" "}
            <p className="text-sm text-muted-foreground">{prospectRole}</p>{" "}
          </div>{" "}
        </div>{" "}
        {/* Scenario block — nested navy glass */}{" "}
        <div
          className={cn(
            "rounded-xl border backdrop-blur-sm p-5 mb-5",
            darkMode
              ? "bg-card/60 border-border"
              : "bg-muted/30 border-border",
          )}
        >
          {" "}
          <p className="text-sm font-semibold text-primary mb-2">
            Scenario:
          </p>{" "}
          <p className="text-foreground leading-relaxed mb-4">
            {prospectPrompt}
          </p>{" "}
          <div
            className={cn(
              "flex items-center gap-2 py-3 px-4 rounded-lg border-2",
              darkMode
                ? "border-primary/50 bg-primary/5 "
                : "border-primary/30 bg-muted/20",
            )}
          >
            {" "}
            <MessageCircle className="w-4 h-4 text-primary shrink-0" />{" "}
            <span className="text-sm text-muted-foreground">
              Your turn — how would you respond?
            </span>{" "}
          </div>{" "}
        </div>{" "}
        {/* CTA: Start speaking (real call when moduleId set); then Continue */}
        <div className="mb-6">
          {!practiceDone ? (
            <button
              type="button"
              onClick={handleStartSpeaking}
              disabled={isStartingCall}
              className={cn(
                "w-full py-4 rounded-xl font-semibold text-base text-foreground flex items-center justify-center gap-2 transition-all border border-border bg-muted hover:bg-muted/80",
                "disabled:opacity-70 disabled:cursor-not-allowed",
              )}
            >
              {isStartingCall ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Phone className="w-5 h-5" />
              )}{" "}
              {isStartingCall ? "Starting…" : "Start speaking"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onMarkComplete}
              className="w-full py-4 rounded-xl font-semibold text-base bg-muted text-foreground border border-border hover:bg-muted/80 flex items-center justify-center gap-2"
            >
              {" "}
              Continue{" "}
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                {" "}
                <path d="M5 12h14M12 5l7 7-7 7" />{" "}
              </svg>{" "}
            </button>
          )}{" "}
        </div>{" "}
        {/* Coaching hints */}{" "}
        {coachingHints?.length ? (
          <div
            className={cn(
              "rounded-xl p-4",
              darkMode ? "bg-muted/40" : "bg-muted/20",
            )}
          >
            {" "}
            <p className="font-bold text-foreground mb-3">
              Coaching hints
            </p>{" "}
            <ul className="space-y-2 text-foreground text-sm">
              {" "}
              {coachingHints.map((hint, i) => (
                <li key={i} className="flex items-start gap-2">
                  {" "}
                  <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />{" "}
                  <span>{hint}</span>{" "}
                </li>
              ))}{" "}
              <li className="flex items-start gap-2">
                {" "}
                <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />{" "}
                <span>Practice for up to {timeLimit} seconds.</span>{" "}
              </li>{" "}
            </ul>{" "}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Practice for up to {timeLimit} seconds.
          </p>
        )}{" "}
      </div>{" "}
    </div>
    {callSession && (
      <CallModal
        isOpen={!!callSession}
        sessionId={callSession.sessionId}
        wsUrl={callSession.wsUrl}
        personaName={callSession.personaName ?? "AI Prospect"}
        objectives={callSession.objectives}
        onClose={handleCallClose}
        onComplete={handleCallComplete}
      />
    )}
  </>
  );
}