"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FlashcardBlock } from "../../types";
interface FlashcardCardProps {
  block: FlashcardBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}
export function FlashcardCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
}: FlashcardCardProps) {
  const cards = block.content.cards ?? [];
  const tip = block.content.tip;
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  if (cards.length === 0) return null;
  const current = cards[index]!;
  const isLast = index === cards.length - 1;
  const handleNext = () => {
    if (isLast) {
      onMarkComplete();
    } else {
      setIndex((i) => i + 1);
      setFlipped(false);
    }
  };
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
        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-2xl sm:text-3xl font-bold text-foreground mb-2 leading-[1.35]"
        >
          {" "}
          {block.title}{" "}
        </motion.h2>{" "}
        {tip && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="text-sm text-foreground/80 leading-loose mb-6"
          >
            {" "}
            {tip}{" "}
          </motion.p>
        )}{" "}
        <div style={{ perspective: "1000px" }} className="max-w-2xl mx-auto">
          {" "}
          <AnimatePresence mode="wait">
            {" "}
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25 }}
            >
              {" "}
              <motion.div
                onClick={() => setFlipped(!flipped)}
                animate={{ rotateY: flipped ? 180 : 0 }}
                transition={{ duration: 0.5, type: "spring", stiffness: 120 }}
                style={{ transformStyle: "preserve-3d", cursor: "pointer" }}
                className="relative w-full min-h-[300px] sm:min-h-[340px]"
              >
                {" "}
                {/* Front: question — red glassmorphism */}{" "}
                <div
                  style={{ backfaceVisibility: "hidden" }}
                  className={cn(
                    "absolute inset-0 rounded-2xl flex flex-col justify-center text-center p-8 border-2 backdrop-blur-xl",
                    darkMode
                      ? "bg-primary/20 border-primary/50 "
                      : "bg-primary/10 border-primary/40",
                  )}
                >
                  {" "}
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-4">
                    {" "}
                    Question • Tap to flip{" "}
                  </p>{" "}
                  <h3 className="text-lg sm:text-xl font-bold text-foreground leading-relaxed">
                    {" "}
                    {current.front}{" "}
                  </h3>{" "}
                </div>{" "}
                {/* Back: answer — red glassmorphism */}{" "}
                <div
                  style={{
                    backfaceVisibility: "hidden",
                    transform: "rotateY(180deg)",
                  }}
                  className={cn(
                    "absolute inset-0 rounded-2xl flex flex-col justify-center text-center p-8 border-2 backdrop-blur-xl",
                    darkMode
                      ? "bg-primary/25 border-primary/60 "
                      : "bg-primary/15 border-primary/50 ",
                  )}
                >
                  {" "}
                  <p
                    className={cn(
                      "text-xs font-bold uppercase tracking-wider mb-4",
                      darkMode ? "text-white" : "text-foreground",
                    )}
                  >
                    {" "}
                    Answer{" "}
                  </p>{" "}
                  <div
                    className={cn(
                      "text-[15px] sm:text-base leading-loose whitespace-pre-line",
                      darkMode ? "text-white" : "text-foreground",
                    )}
                  >
                    {" "}
                    {current.back}{" "}
                  </div>{" "}
                </div>{" "}
              </motion.div>{" "}
            </motion.div>{" "}
          </AnimatePresence>{" "}
        </div>{" "}
        <div className="flex items-center justify-between max-w-2xl mx-auto gap-4 mt-8">
          {" "}
          <button
            type="button"
            onClick={() => {
              setIndex((i) => Math.max(0, i - 1));
              setFlipped(false);
            }}
            disabled={index === 0}
            className={cn(
              "flex items-center gap-2 py-3.5 px-5 rounded-xl font-semibold text-sm text-white transition-all disabled:opacity-40 disabled:pointer-events-none",
              darkMode
                ? "bg-accent/90 border-2 border-accent hover:bg-accent"
                : "bg-accent border-2 border-accent text-white hover:bg-accent/90",
            )}
          >
            {" "}
            <ChevronLeft className="w-4 h-4" /> Previous{" "}
          </button>{" "}
          <span className="text-sm font-medium text-foreground tabular-nums">
            {" "}
            {index + 1} / {cards.length}{" "}
          </span>{" "}
          <button
            type="button"
            onClick={handleNext}
            className={cn(
              "flex items-center gap-2 py-3.5 px-5 rounded-xl font-semibold text-sm text-white transition-all",
              darkMode
                ? "bg-primary border-2 border-primary hover:opacity-90"
                : "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            {" "}
            {isLast ? "Complete" : "Next"}{" "}
            <ChevronRight className="w-4 h-4" />{" "}
          </button>{" "}
        </div>{" "}
      </div>{" "}
    </div>
  );
}
