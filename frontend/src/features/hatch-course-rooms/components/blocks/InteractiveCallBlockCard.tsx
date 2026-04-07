"use client";
import { useState } from "react";
import { MessageCircle, User, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InteractiveCallBlock } from "../../types";
import type { PhaseFlowActions } from "../../phaseFlow";
interface InteractiveCallBlockCardProps {
  block: InteractiveCallBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
  phaseFlowActions?: PhaseFlowActions;
} /** Straight red line between You and Prospect. */
function ConnectorLine() {
  return (
    <div className="flex-1 min-w-0 flex items-center px-2 h-px">
      {" "}
      <div className="w-full h-px bg-hatchFlow-accent" />{" "}
    </div>
  );
}
export function InteractiveCallBlockCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
  phaseFlowActions,
}: InteractiveCallBlockCardProps) {
  const [practiceDone, setPracticeDone] = useState(false);
  const handleContinue = () => {
    phaseFlowActions?.setCallQuality("ok");
    onMarkComplete();
  };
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
  return (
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
              ? "border-hatchFlow-accent/60 text-hatchFlow-foreground "
              : "border-hatchFlow-accent/40 text-hatchFlow-accent",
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
                  ? "bg-hatchFlow-accent/20 border-hatchFlow-accent text-hatchFlow-accent "
                  : "bg-hatchFlow-accent/10 border-hatchFlow-accent text-hatchFlow-accent",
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
                  ? "bg-hatchFlow-accent/20 border-hatchFlow-accent text-hatchFlow-accent "
                  : "bg-hatchFlow-accent/10 border-hatchFlow-accent text-hatchFlow-accent",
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
          <p className="text-sm font-semibold text-hatchFlow-accent mb-2">
            Scenario:
          </p>{" "}
          <p className="text-foreground leading-relaxed mb-4">
            {prospectPrompt}
          </p>{" "}
          <div
            className={cn(
              "flex items-center gap-2 py-3 px-4 rounded-lg border-2",
              darkMode
                ? "border-hatchFlow-accent/50 bg-hatchFlow-accent/5 "
                : "border-hatchFlow-accent/30 bg-muted/20",
            )}
          >
            {" "}
            <MessageCircle className="w-4 h-4 text-hatchFlow-accent shrink-0" />{" "}
            <span className="text-sm text-muted-foreground">
              Your turn — how would you respond?
            </span>{" "}
          </div>{" "}
        </div>{" "}
        {/* CTA: Start speaking (mock — no mic); then Continue */}{" "}
        <div className="mb-6">
          {" "}
          {!practiceDone ? (
            <button
              type="button"
              onClick={() => setPracticeDone(true)}
              className={cn(
                "w-full py-4 rounded-xl font-semibold text-base text-hatchFlow-foreground flex items-center justify-center gap-2 transition-all",
                darkMode ? "bg-hatchFlow-accent " : "bg-hatchFlow-accent hover:opacity-90",
              )}
            >
              {" "}
              <MessageCircle className="w-5 h-5" /> Start speaking{" "}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              className="w-full py-4 rounded-xl font-semibold text-base bg-success text-success-foreground hover:opacity-90 flex items-center justify-center gap-2"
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
                  <Check className="w-4 h-4 text-hatchFlow-accent shrink-0 mt-0.5" />{" "}
                  <span>{hint}</span>{" "}
                </li>
              ))}{" "}
              <li className="flex items-start gap-2">
                {" "}
                <Check className="w-4 h-4 text-hatchFlow-accent shrink-0 mt-0.5" />{" "}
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
  );
}
