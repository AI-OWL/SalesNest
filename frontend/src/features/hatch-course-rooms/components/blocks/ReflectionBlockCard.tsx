"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  MessageCircle,
  Sparkles,
  TrendingUp,
  Target,
  Rocket,
  ChevronRight,
} from "lucide-react";
import type { ReflectionBlock as ReflectionBlockType } from "../../types";
import { cn } from "@/lib/utils";
export interface ReflectionBlockCardProps {
  block: ReflectionBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}
const DEFAULT_TIP =
  "Tip: Say your answer out loud first, then write it. e.g. I will state the one problem we solve before listing features.";
export function ReflectionBlockCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
}: ReflectionBlockCardProps) {
  const [value, setValue] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const ready = value.trim().length > 10;
  const tip = block.content.placeholder ?? DEFAULT_TIP;
  const handleSubmit = () => {
    if (ready) setSubmitted(true);
  };
  const feedback = [
    {
      label: "Strength",
      icon: TrendingUp,
      text: "Shows good awareness of prospect needs",
    },
    {
      label: "Improvement",
      icon: Target,
      text: "Try addressing the timeline concern directly",
    },
    {
      label: "Next Action",
      icon: Rocket,
      text: "Practice reframing budget objections",
    },
  ];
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
        {/* Header: icon + title — red */}{" "}
        <div className="flex items-center gap-4 mb-6">
          {" "}
          <div
            className={cn(
              "w-12 h-12 rounded-full flex items-center justify-center border-2 shrink-0",
              darkMode
                ? "bg-primary/20 border-primary text-primary "
                : "bg-primary/10 border-primary/40 text-primary",
            )}
          >
            {" "}
            <MessageCircle className="w-6 h-6" />{" "}
          </div>{" "}
          <h2 className="text-xl sm:text-2xl font-bold text-foreground">
            {" "}
            {block.title}{" "}
          </h2>{" "}
        </div>{" "}
        {/* Reflect label + question — red icon */}{" "}
        <div className="flex items-start gap-3 mb-5">
          {" "}
          <div
            className={cn(
              "w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2",
              darkMode
                ? "bg-primary/15 border-primary text-primary "
                : "bg-primary/10 border-primary/30 text-primary",
            )}
          >
            {" "}
            <MessageCircle className="w-4 h-4" />{" "}
          </div>{" "}
          <div className="min-w-0">
            {" "}
            <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1.5">
              Reflect
            </p>{" "}
            <p className="text-base leading-relaxed text-foreground">
              {block.content.prompt}
            </p>{" "}
          </div>{" "}
        </div>{" "}
        {/* Textarea: red border, top highlight */}{" "}
        <div className="space-y-4">
          {" "}
          <div className="relative">
            {" "}
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={tip}
              rows={5}
              disabled={submitted}
              className={cn(
                "w-full rounded-xl px-5 py-4 text-[15px] leading-relaxed resize-y border-2 bg-white/5 backdrop-blur-sm text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-70",
                darkMode
                  ? "border-primary/30 placeholder:text-muted-foreground focus-visible:border-primary/50"
                  : "border-primary/30 placeholder:text-muted-foreground focus-visible:border-primary/50",
              )}
              style={{ minHeight: 160 }}
            />{" "}
            {!submitted && value.length > 0 && (
              <div className="absolute bottom-4 right-4">
                {" "}
                <span
                  className={cn(
                    "text-xs font-semibold px-2.5 py-1 rounded-full",
                    ready
                      ? "bg-success/15 text-success"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {" "}
                  {ready
                    ? "✓ Ready"
                    : `${Math.max(0, 11 - value.length)} more`}{" "}
                </span>{" "}
              </div>
            )}{" "}
          </div>{" "}
          {!submitted && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!ready}
              className={cn(
                "w-full py-4 px-6 rounded-full font-semibold text-base text-primary-foreground flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-transparent",
                darkMode
                  ? "bg-primary hover:opacity-95"
                  : "bg-primary hover:opacity-90",
              )}
            >
              {" "}
              Submit reflection <ChevronRight className="w-5 h-5" />{" "}
            </button>
          )}{" "}
        </div>{" "}
        {submitted && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-8 space-y-5"
          >
            {" "}
            <div className="flex items-center gap-3">
              {" "}
              <div
                className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                  darkMode
                    ? "bg-primary/20 border border-primary/30"
                    : "bg-primary/10 border border-primary/30",
                )}
              >
                {" "}
                <Sparkles className="w-5 h-5 text-primary" />{" "}
              </div>{" "}
              <div>
                {" "}
                <h3 className="font-bold text-foreground">Feedback</h3>{" "}
                <p className="text-xs text-muted-foreground">
                  Based on your reflection
                </p>{" "}
              </div>{" "}
            </div>{" "}
            <div className="grid gap-3 sm:grid-cols-3">
              {" "}
              {feedback.map((item, i) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className={cn(
                    "p-4 rounded-xl border",
                    darkMode
                      ? "bg-white/5 border-white/10"
                      : "bg-muted/30 border-border",
                  )}
                >
                  {" "}
                  <div className="flex items-center gap-2 mb-2">
                    {" "}
                    <item.icon className="w-4 h-4 text-primary" />{" "}
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {item.label}
                    </p>{" "}
                  </div>{" "}
                  <p className="text-sm leading-relaxed text-foreground">
                    {item.text}
                  </p>{" "}
                </motion.div>
              ))}{" "}
            </div>{" "}
          </motion.div>
        )}{" "}
        {submitted && (
          <button
            type="button"
            onClick={onMarkComplete}
            className={cn(
              "mt-6 w-full py-4 px-6 rounded-full font-semibold text-base text-primary-foreground flex items-center justify-center",
              darkMode ? "bg-primary " : "bg-primary hover:opacity-90",
            )}
          >
            {" "}
            Complete reflection{" "}
          </button>
        )}{" "}
      </div>{" "}
    </div>
  );
}
