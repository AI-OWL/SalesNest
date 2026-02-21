'use client';

import { motion } from 'framer-motion';
import { BookOpen, Headphones, PenLine, ChevronRight, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModuleIntroBlock } from '../../types';

interface ModuleIntroCardProps {
  block: ModuleIntroBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
  stepIndex?: number;
  totalSteps?: number;
}

const ACTIVITIES = [
  { icon: BookOpen,   label: 'Read',     duration: '5 min'  },
  { icon: Headphones, label: 'Listen',   duration: '8 min'  },
  { icon: PenLine,    label: 'Practice', duration: '10 min' },
] as const;

export function ModuleIntroCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
  stepIndex,
  totalSteps,
}: ModuleIntroCardProps) {
  const { body } = block.content;
  const showPill = stepIndex != null && totalSteps != null && totalSteps > 0;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border',
        'bg-card',
        
        'shadow-none',
      )}
    >
      {/* Top edge red glow line */}

      {/* Background radial glow */}
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[600px] h-72 bg-[radial-gradient(ellipse,hsl(var(--primary)/0.07)_0%,transparent_70%)] pointer-events-none" />

      {/* Slow scan-line sweep — add to tailwind.config: keyframes: { scan: { '0%': { top:'0%', opacity:'0' }, '5%': { opacity:'1' }, '95%': { opacity:'1' }, '100%': { top:'100%', opacity:'0' } } }, animation: { scan: 'scan 6s linear infinite' } */}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />

      {/* ── Content ── */}
      <div className="relative z-10 flex flex-col items-center text-center px-8 sm:px-12 py-6 sm:py-8">

        {/* LESSON PILL + DOT TRACKER */}
        {showPill && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="flex items-center gap-3 mb-3"
          >
            {/* Pill */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-accent/40 bg-accent/[0.08] text-accent">
              <BookOpen className="w-3 h-3" strokeWidth={1.8} />
              <span className="text-[10px] font-bold tracking-[0.18em] uppercase">
                Lesson {stepIndex! + 1} of {totalSteps}
              </span>
            </div>

            {/* Dot tracker */}
            <div className="flex items-center gap-[5px] pl-3 border-l border-border">
              {Array.from({ length: totalSteps! }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    'rounded-full transition-all duration-200',
                    i < stepIndex!
                      ? 'w-[5px] h-[5px] bg-accent/50'
                      : i === stepIndex!
                      ? 'w-[5px] h-[5px] bg-primary shadow-[0_0_6px_hsl(var(--primary)/0.8)] scale-125'
                      : 'w-[5px] h-[5px] bg-muted/30',
                  )}
                />
              ))}
            </div>
          </motion.div>
        )}

        {/* EYEBROW */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.07 }}
          className="text-[11px] font-medium tracking-[0.14em] uppercase text-foreground mb-2"
        >
          Module 1 &nbsp;·&nbsp; Understanding Product
        </motion.p>

        {/* TITLE */}
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.11 }}
          className="font-extrabold leading-[1.08] tracking-tight mb-3"
          style={{ fontSize: 'clamp(36px, 5vw, 58px)' }}
        >
          {/* Line 1 — white */}
          <span className="block text-foreground">Know what</span>
          {/* Line 2 — coral → red gradient matching screenshot */}
          <span
            className="block"
            style={{
              background: 'linear-gradient(135deg, hsl(var(--primary) / 0.35) 10%, hsl(var(--primary)) 90%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            you're selling.
          </span>
        </motion.h2>

        {/* DESCRIPTION */}
        {body && (
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.15 }}
            className="text-[15px] leading-[1.75] text-foreground max-w-[540px] mb-4"
          >
            {body}
          </motion.p>
        )}

        {/* ACTIVITY PILLS */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="flex flex-wrap items-center justify-center gap-3 mb-4"
        >
          {ACTIVITIES.map(({ icon: Icon, label, duration }) => (
            <button
              key={label}
              type="button"
              className={cn(
                'group inline-flex items-center gap-2.5',
                'px-5 py-3 rounded-full',
                'border border-border bg-muted/10',
                'text-sm font-semibold text-foreground',
                'transition-all duration-200',
                'hover:border-accent/35 hover:bg-accent/[0.06] hover:text-foreground',
                'hover:-translate-y-0.5 hover:shadow-lg',
              )}
            >
              <Icon
                className="w-4 h-4 text-accent/70 group-hover:text-accent transition-colors"
                strokeWidth={1.5}
              />
              <span>{label}</span>
              <span className="text-[10px] font-medium text-foreground ml-0.5">{duration}</span>
            </button>
          ))}
        </motion.div>

        {/* DIVIDER */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.24 }}
          className="w-full h-px bg-gradient-to-r from-transparent via-foreground/10 to-transparent mb-4"
        />

        {/* CTA ROW */}
        {!isCompleted && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.28 }}
            className="flex items-center gap-5"
          >
            {/* Begin learning — solid red button */}
            <button
              type="button"
              onClick={onMarkComplete}
              className={cn(
                'group relative inline-flex items-center gap-3',
                'px-8 py-3.5 rounded-full',
                'bg-primary border-2 border-primary',
                'text-foreground text-[15px] font-bold',
                'transition-all duration-200',
                'hover:bg-primary/90 hover:border-primary/90',
                'hover:shadow-[0_0_0_3px_hsl(var(--primary)/0.25),0_0_28px_hsl(var(--primary)/0.3)]',
                'hover:-translate-y-0.5',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
              )}
            >
              <span className="relative">Begin learning</span>
              <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-foreground/20 group-hover:bg-foreground/30 transition-all duration-200">
                <ChevronRight
                  className="w-3.5 h-3.5 text-foreground group-hover:translate-x-0.5 transition-transform duration-200"
                  strokeWidth={2.5}
                />
              </span>
            </button>

            {/* Skip intro ghost */}
            <button
              type="button"
              className="text-[13px] font-medium text-foreground hover:text-foreground transition-colors px-2 py-1"
            >
              Skip intro
            </button>
          </motion.div>
        )}

        

      </div>
    </div>
  );
}
