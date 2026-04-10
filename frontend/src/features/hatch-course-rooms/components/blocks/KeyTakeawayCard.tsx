"use client";
import { motion } from "framer-motion";
import { Lightbulb, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { KeyTakeawayBlock } from "../../types"; /** Renders text with optional **bold** segments */
function withBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-bold text-foreground">
        {" "}
        {p.slice(2, -2)}{" "}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}
interface KeyTakeawayCardProps {
  block: KeyTakeawayBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}
export function KeyTakeawayCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
}: KeyTakeawayCardProps) {
  const { headline, body, points } = block.content;
  const hasPoints = points && points.length > 0;
  const firstPoint = hasPoints ? points[0] : body;
  const restPoints = hasPoints && points.length > 1 ? points.slice(1) : [];
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border w-full",
        "bg-card",
        "shadow-none",
      )}
    >
      {" "}
      {/* Scan-line sweep */}{" "}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />{" "}
      <div className="relative z-10 py-10 sm:py-12 px-8 sm:px-10">
        {" "}
        {/* ── EYEBROW ── */}{" "}
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="text-[10px] font-bold tracking-[0.18em] uppercase text-foreground mb-3"
        >
          {" "}
          Key Takeaway{" "}
        </motion.p>{" "}
        {/* ── HEADLINE ── */}{" "}
        <motion.h2
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04 }}
          className="font-extrabold leading-[1.1] tracking-tight mb-8"
          style={{ fontSize: "clamp(22px, 3vw, 34px)" }}
        >
          {" "}
          {/* First word(s) white, rest coral — mirrors module intro style */}{" "}
          <span className="text-foreground">{headline}</span>{" "}
        </motion.h2>{" "}
        {/* ── FIRST POINT — teal lightbulb card ── */}{" "}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
          className={cn(
            "flex items-start gap-4 mb-5 p-5 rounded-xl",
            "border border-accent/20 bg-accent/[0.04]",
          )}
        >
          {" "}
          {/* Icon badge */}{" "}
          <span className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center bg-accent/10 border border-accent/30 text-accent mt-0.5">
            {" "}
            <Lightbulb className="w-4.5 h-4.5" strokeWidth={1.5} />{" "}
          </span>{" "}
          <p className="text-[14.5px] leading-[1.8] text-foreground pt-0.5">
            {" "}
            {withBold(firstPoint ?? "")}{" "}
          </p>{" "}
        </motion.div>{" "}
        {/* ── REST POINTS — styled bullet list ── */}{" "}
        {restPoints.length > 0 && (
          <ul className="flex flex-col gap-3 mb-2">
            {" "}
            {restPoints.map((point, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: 0.12 + i * 0.06 }}
                className={cn(
                  "group flex items-start gap-4 px-5 py-4 rounded-xl",
                  "border border-border bg-muted/10",
                  "transition-all duration-200",
                  "hover:border-accent/20 hover:bg-accent/[0.03]",
                )}
              >
                {" "}
                {/* Teal bullet dot */}{" "}
                <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-accent/70 group-hover:bg-accent transition-colors mt-[9px]" />{" "}
                <p className="flex-1 text-[13.5px] leading-[1.75] text-foreground group-hover:text-foreground transition-colors duration-200">
                  {" "}
                  {withBold(point)}{" "}
                </p>{" "}
                {/* Index */}{" "}
                <span className="flex-shrink-0 text-[10px] font-bold tabular-nums text-foreground group-hover:text-accent/35 transition-colors duration-200 pt-0.5">
                  {" "}
                  {String(i + 2).padStart(2, "0")}{" "}
                </span>{" "}
              </motion.li>
            ))}{" "}
          </ul>
        )}{" "}
        {/* ── CTA ── */}{" "}
        {!isCompleted && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.35,
              delay: 0.2 + restPoints.length * 0.06,
            }}
            className="mt-8"
          >
            {" "}
            <button
              type="button"
              onClick={onMarkComplete}
              className={cn(
                "group relative inline-flex items-center gap-3",
                "px-7 py-3 rounded-full",
                "bg-muted border-2 border-border",
                "text-foreground text-[13px] font-bold",
                "transition-all duration-200",
                "hover:bg-muted/80 hover:border-border",
                "hover:shadow-none",
                "hover:-translate-y-0.5",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-hatchFlow-accent/50",
              )}
            >
              {" "}
              <span className="relative">Apply to Next Call</span>{" "}
              <span className="relative flex items-center justify-center w-5 h-5 rounded-full bg-foreground/20 group-hover:bg-foreground/30 transition-all duration-200">
                {" "}
                <ArrowRight
                  className="w-3 h-3 text-foreground group-hover:translate-x-0.5 transition-transform duration-200"
                  strokeWidth={2.5}
                />{" "}
              </span>{" "}
            </button>{" "}
          </motion.div>
        )}{" "}
      </div>{" "}
    </div>
  );
}
