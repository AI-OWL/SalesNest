"use client";

import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { ArenaIntroScreen } from "../screenFlowTypes";

const easeSmooth = [0.34, 1.1, 0.64, 1] as const;

export interface ArenaIntroProps {
  screen: ArenaIntroScreen;
  onComplete: () => void;
  onEnterArena?: () => void;
  fullScreen?: boolean;
}

/**
 * Immersive arena gate — single full-bleed experience, no stage list.
 * One headline, one line of copy, one CTA. Feels like stepping into the arena.
 */
export function ArenaIntro({
  screen,
  onComplete,
  onEnterArena,
  fullScreen = false,
}: ArenaIntroProps) {
  const { title, body } = screen.payload;
  const accent = "hsl(var(--hatch-flow-accent))";
  const accentGlow = "hsl(var(--hatch-flow-accent) / 0.2)";
  const accentBg = "hsl(var(--hatch-flow-accent) / 0.06)";
  const accentBorder = "hsl(var(--hatch-flow-accent) / 0.2)";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className={cn(
        "flex flex-col flex-1 min-h-0 w-full overflow-hidden",
        fullScreen && "h-full justify-center items-center"
      )}
    >
      {/* Full-bleed ambient background */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 80% 50% at 50% 120%, ${accentGlow} 0%, transparent 50%),
            radial-gradient(ellipse 60% 40% at 50% 0%, ${accentBg} 0%, transparent 45%),
            hsl(var(--background))
          `,
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 50%, ${accentBorder} 1px, transparent 1px)`,
          backgroundSize: "32px 32px",
        }}
      />

      <div className="relative z-10 flex flex-col items-center justify-center flex-1 px-6 py-12 text-center">
        {/* Arena ring — breathing glow */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: easeSmooth }}
          className="relative flex items-center justify-center w-36 h-36 sm:w-44 sm:h-44 mb-8"
        >
          <motion.div
            animate={{
              boxShadow: [
                `0 0 0 1px ${accentBorder}, 0 0 30px ${accentGlow}`,
                `0 0 0 3px ${accentBorder}, 0 0 50px ${accentGlow}`,
                `0 0 0 1px ${accentBorder}, 0 0 30px ${accentGlow}`,
              ],
            }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-0 rounded-full"
            style={{ background: accentBg, border: `1px solid ${accentBorder}` }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center text-3xl sm:text-4xl font-bold text-foreground/95 border-2 border-hatchFlow-accent/40 bg-card/95 shadow-xl"
          >
            ⚔
          </motion.div>
        </motion.div>

        <motion.span
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground mb-3"
        >
          Arena
        </motion.span>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25, ease: easeSmooth }}
          className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground max-w-xl leading-tight"
        >
          {title}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="mt-4 text-sm sm:text-base text-muted-foreground max-w-md leading-relaxed"
        >
          {body}
        </motion.p>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.5 }}
          className="mt-2 text-[11px] uppercase tracking-widest text-muted-foreground/80"
        >
          Brief → Call → Feedback · 4 stages
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.55 }}
          className="mt-10"
        >
          {onEnterArena ? (
            <button
              type="button"
              onClick={onEnterArena}
              className="px-8 py-4 rounded-xl font-bold text-sm uppercase tracking-[0.2em] text-hatchFlow-foreground bg-hatchFlow-accent hover:bg-hatchFlow-accent/90 focus:outline-none focus:ring-2 focus:ring-hatchFlow-accent focus:ring-offset-2 focus:ring-offset-background transition-all shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]"
            >
              Enter the arena
            </button>
          ) : (
            <span className="text-xs font-bold uppercase tracking-widest text-hatchFlow-accent/90">
              ▶ Enter the arena
            </span>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}
