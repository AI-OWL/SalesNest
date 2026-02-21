"use client";
import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Lightbulb,
  Target,
  Handshake,
  Clock,
  CheckCheck,
  ChevronDown,
} from "lucide-react";
import type { ConceptBlock } from "../../types";
import { cn } from "@/lib/utils";
const CONCEPT_ICONS = [Lightbulb, Target, Handshake];
function withBold(text: string, darkMode: boolean) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong
        key={i}
        className={cn(
          "font-semibold",
          "text-foreground",
        )}
      >
        {" "}
        {p.slice(2, -2)}{" "}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}
interface ConceptCardProps {
  block: ConceptBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}
export function ConceptCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
}: ConceptCardProps) {
  const { body, concepts, paragraphs } = block.content;
  const list = concepts ?? [];
  const paras = paragraphs ?? [];
  const hasList = list.length > 0;
  const hasParas = paras.length > 0;
  const contentRef = useRef<HTMLDivElement>(null);
  const [readingProgress, setReadingProgress] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const max = scrollHeight - clientHeight;
      setCanScroll(max > 2);
      const pct =
        max <= 0
          ? scrollTop > 0
            ? 100
            : 0
          : Math.min(100, Math.round((scrollTop / max) * 100));
      setReadingProgress(pct);
    };
    onScroll();
    const ro = new ResizeObserver(() => onScroll());
    ro.observe(el);
    el.addEventListener("scroll", onScroll);
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
    };
  }, [body, list.length, paras.length]);
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border",
        "bg-card",
        "shadow-none",
      )}
    >
      {" "}
      {/* Scan-line animation — add to tailwind.config keyframes: scan: { '0%': { top:'0%', opacity:'0' }, '5%': { opacity:'1' }, '95%': { opacity:'1' }, '100%': { top:'100%', opacity:'0' } } animation: { scan: 'scan 6s linear infinite' } */}{" "}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />{" "}
      {/* ── READING PROGRESS BAR ── */}{" "}
      <div className="relative z-10 px-8 sm:px-10 pt-6 pb-4 border-b border-border/[0.06]">
        {" "}
        <div className="flex items-center justify-between mb-2.5">
          {" "}
          <div className="flex items-center gap-3">
            {" "}
            <span className="text-[10px] font-bold tracking-[0.18em] uppercase text-accent/80">
              {" "}
              Reading Progress{" "}
            </span>{" "}
            {(hasParas || hasList) && (
              <span className="text-[10px] font-medium text-foreground">
                {" "}
                {hasParas
                  ? `${paras.length} paragraph${paras.length !== 1 ? "s" : ""}`
                  : `${list.length} concept${list.length !== 1 ? "s" : ""}`}{" "}
              </span>
            )}{" "}
          </div>{" "}
          <span className="text-[11px] font-bold tabular-nums text-accent">
            {" "}
            {readingProgress}%{" "}
          </span>{" "}
        </div>{" "}
        {/* Track */}{" "}
        <div className="relative h-1 w-full rounded-full bg-muted/[0.06] overflow-hidden">
          {" "}
          {/* Fill */}{" "}
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent to-accent/80"
            initial={{ width: 0 }}
            animate={{ width: `${readingProgress}%` }}
            transition={{ type: "tween", duration: 0.35 }}
          />{" "}
          {/* Shimmer on fill */}{" "}
          {readingProgress > 0 && (
            <motion.div
              className="absolute inset-y-0 w-8 bg-gradient-to-r from-transparent via-foreground/30 to-transparent"
              animate={{ left: ["0%", "100%"] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
            />
          )}{" "}
        </div>{" "}
      </div>{" "}
      {/* ── TITLE ── */}{" "}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 px-8 sm:px-10 pt-7 pb-1"
      >
        {" "}
        <p className="text-[10px] font-bold tracking-[0.16em] uppercase text-foreground mb-2">
          {" "}
          Concept{" "}
        </p>{" "}
        <h2
          className="font-extrabold leading-[1.1] tracking-tight"
          style={{ fontSize: "clamp(22px, 3vw, 32px)" }}
        >
          {" "}
          <span className="text-foreground">{block.title}</span>{" "}
        </h2>{" "}
      </motion.div>{" "}
      {/* ── SCROLLABLE BODY ── */}{" "}
      <div
        ref={contentRef}
        className="relative z-10 px-8 sm:px-10 py-6 max-h-[50vh] overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border hover:scrollbar-thumb-foreground/30"
      >
        {" "}
        {/* Body copy */}{" "}
        {body && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="text-[14px] leading-[1.85] text-foreground mb-7"
          >
            {" "}
            {withBold(body, darkMode)}{" "}
          </motion.p>
        )}{" "}
        {/* Paragraphs (when content is paragraph-style) */}{" "}
        {hasParas && (
          <div className="flex flex-col gap-6">
            {" "}
            {paras.map((text, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.06 + i * 0.05 }}
                className={cn(
                  "relative pl-5 border-l-2 border-border/[0.08]",
                  "text-[14px] leading-[1.85] text-foreground",
                )}
              >
                {" "}
                <span className="absolute left-0 top-0 -translate-x-1/2 w-2 h-2 rounded-full bg-accent/50" />{" "}
                <span className="block">{withBold(text, darkMode)}</span>{" "}
              </motion.div>
            ))}{" "}
          </div>
        )}{" "}
        {/* Concept list (when content is point-style) */}{" "}
        {hasList && !hasParas && (
          <ul className="flex flex-col gap-3">
            {" "}
            {list.map((item, i) => {
              const Icon = CONCEPT_ICONS[i % CONCEPT_ICONS.length];
              return (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.08 + i * 0.06 }}
                  className={cn(
                    "group relative flex items-start gap-4 p-4 rounded-xl overflow-hidden",
                    darkMode
                      ? "border border-border/[0.06] bg-muted/[0.03]"
                      : "border border-border bg-card/70",
                    "transition-all duration-200",
                    darkMode
                      ? "hover:border-accent/30 hover:bg-accent/[0.05]"
                      : "hover:border-border hover:bg-muted/40",
                  )}
                >
                  {" "}
                  <div className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full bg-accent/0 group-hover:bg-accent/60 transition-colors duration-200" />{" "}
                  <div
                    className={cn(
                      "flex-shrink-0 w-10 h-10 rounded-lg",
                      "flex items-center justify-center",
                      "border border-border/10 bg-muted/[0.05]",
                      "group-hover:border-accent/35 group-hover:bg-accent/[0.08]",
                      "transition-all duration-200",
                    )}
                  >
                    {" "}
                    <Icon
                      className="w-5 h-5 text-foreground group-hover:text-accent transition-colors duration-200"
                      strokeWidth={1.5}
                    />{" "}
                  </div>{" "}
                  <p
                    className={cn(
                      "flex-1 text-[14px] leading-[1.7] transition-colors duration-200 pt-0.5",
                      darkMode
                        ? "text-foreground group-hover:text-foreground"
                        : "text-foreground group-hover:text-foreground",
                    )}
                  >
                    {" "}
                    {item}{" "}
                  </p>{" "}
                  <span className="flex-shrink-0 min-w-[28px] text-center text-[10px] font-bold tabular-nums py-1 px-1.5 rounded-md bg-muted/[0.06] text-foreground group-hover:text-accent/70 group-hover:bg-accent/10 transition-all duration-200">
                    {" "}
                    {String(i + 1).padStart(2, "0")}{" "}
                  </span>{" "}
                </motion.li>
              );
            })}{" "}
          </ul>
        )}{" "}
        {/* Scroll hint when more content below */}{" "}
        {canScroll && readingProgress < 100 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="sticky bottom-0 left-0 right-0 pt-4 pb-1 flex justify-center pointer-events-none"
          >
            {" "}
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground">
              {" "}
              <ChevronDown
                className="w-3.5 h-3.5 animate-bounce"
                strokeWidth={2}
              />{" "}
              Scroll to see all{" "}
            </span>{" "}
          </motion.div>
        )}{" "}
        {!body && !hasParas && !hasList && (
          <p className="text-[13px] text-foreground italic py-4">
            No content in this concept.
          </p>
        )}{" "}
      </div>{" "}
      {/* ── FOOTER ── */}{" "}
      <div className="relative z-10 px-8 sm:px-10 py-5 border-t border-border/[0.07] flex items-center justify-between gap-4">
        {" "}
        {/* Mark as Read CTA */}{" "}
        <button
          type="button"
          onClick={onMarkComplete}
          className={cn(
            "group relative inline-flex items-center gap-2.5",
            "px-6 py-2.5 rounded-full",
            "text-[13px] font-bold",
            "transition-all duration-200",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
            isCompleted
              ? [
                  "border-2 border-accent/50 bg-accent/[0.08] text-accent",
                  "cursor-default pointer-events-none",
                ]
              : [
                  "border-2 border-primary bg-primary text-primary-foreground",
                  "hover:bg-primary/90 hover:border-primary/90",
                  "hover:shadow-none",
                  "hover:-translate-y-0.5",
                ],
          )}
        >
          {" "}
          <CheckCheck
            className={cn(
              "relative w-4 h-4",
              isCompleted ? "text-accent" : "text-foreground",
            )}
            strokeWidth={2}
          />{" "}
          <span className="relative">
            {" "}
            {isCompleted ? "Marked as Read" : "Mark as Read"}{" "}
          </span>{" "}
        </button>{" "}
        {/* Estimated time */}{" "}
        <div className="flex items-center gap-1.5 text-foreground">
          {" "}
          <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />{" "}
          <span className="text-[11px] font-medium">
            Estimated time: 5 mins
          </span>{" "}
        </div>{" "}
      </div>{" "}
    </div>
  );
}
