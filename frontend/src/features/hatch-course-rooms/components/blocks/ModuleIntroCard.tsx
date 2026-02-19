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
        'bg-[#0f1322]',
        'border-[#e8392d]/30',
        'shadow-[0_0_0_1px_rgba(232,57,45,0.06),0_32px_80px_rgba(0,0,0,0.6)]',
      )}
    >
      {/* Top edge red glow line */}
      <div className="absolute top-0 left-16 right-16 h-px bg-gradient-to-r from-transparent via-[#e8392d]/50 to-transparent" />

      {/* Background radial glow */}
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[600px] h-72 bg-[radial-gradient(ellipse,rgba(232,57,45,0.07)_0%,transparent_70%)] pointer-events-none" />

      {/* Slow scan-line sweep — add to tailwind.config: keyframes: { scan: { '0%': { top:'0%', opacity:'0' }, '5%': { opacity:'1' }, '95%': { opacity:'1' }, '100%': { top:'100%', opacity:'0' } } }, animation: { scan: 'scan 6s linear infinite' } */}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />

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
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-teal-400/40 bg-teal-400/[0.08] text-teal-400">
              <BookOpen className="w-3 h-3" strokeWidth={1.8} />
              <span className="text-[10px] font-bold tracking-[0.18em] uppercase">
                Lesson {stepIndex! + 1} of {totalSteps}
              </span>
            </div>

            {/* Dot tracker */}
            <div className="flex items-center gap-[5px] pl-3 border-l border-white/10">
              {Array.from({ length: totalSteps! }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    'rounded-full transition-all duration-200',
                    i < stepIndex!
                      ? 'w-[5px] h-[5px] bg-teal-400/50'
                      : i === stepIndex!
                      ? 'w-[5px] h-[5px] bg-[#e8392d] shadow-[0_0_6px_rgba(232,57,45,0.8)] scale-125'
                      : 'w-[5px] h-[5px] bg-white/15',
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
          className="text-[11px] font-medium tracking-[0.14em] uppercase text-white/30 mb-2"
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
          <span className="block text-white">Know what</span>
          {/* Line 2 — coral → red gradient matching screenshot */}
          <span
            className="block"
            style={{
              background: 'linear-gradient(135deg, #ffb8a8 10%, #e8392d 90%)',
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
            className="text-[15px] leading-[1.75] text-white/45 max-w-[540px] mb-4"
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
                'border border-white/10 bg-white/[0.04]',
                'text-sm font-semibold text-white/55',
                'transition-all duration-200',
                'hover:border-teal-400/35 hover:bg-teal-400/[0.06] hover:text-white/80',
                'hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)]',
              )}
            >
              <Icon
                className="w-4 h-4 text-teal-400/70 group-hover:text-teal-400 transition-colors"
                strokeWidth={1.5}
              />
              <span>{label}</span>
              <span className="text-[10px] font-medium text-white/25 ml-0.5">{duration}</span>
            </button>
          ))}
        </motion.div>

        {/* DIVIDER */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.24 }}
          className="w-full h-px bg-gradient-to-r from-transparent via-white/8 to-transparent mb-4"
        />

        {/* CTA ROW */}
        {!isCompleted && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.28 }}
            className="flex items-center gap-5"
          >
            {/* Begin learning — red outlined pill button */}
            <button
              type="button"
              onClick={onMarkComplete}
              className={cn(
                'group relative inline-flex items-center gap-3',
                'px-8 py-3.5 rounded-full',
                'border-2 border-[#e8392d]/60 bg-transparent',
                'text-[#e8392d] text-[15px] font-bold',
                'transition-all duration-200',
                'hover:border-[#e8392d]',
                'hover:shadow-[0_0_0_3px_rgba(232,57,45,0.12),0_0_28px_rgba(232,57,45,0.22)]',
                'hover:-translate-y-0.5',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e8392d]/50',
              )}
            >
              {/* Subtle fill swipe on hover */}
              <div className="absolute inset-0 rounded-full bg-[#e8392d]/0 group-hover:bg-[#e8392d]/8 transition-colors duration-200" />
              <span className="relative">Begin learning</span>
              {/* Chevron circle badge */}
              <span className="relative flex items-center justify-center w-6 h-6 rounded-full bg-[#e8392d]/20 group-hover:bg-[#e8392d]/30 transition-all duration-200">
                <ChevronRight
                  className="w-3.5 h-3.5 text-[#e8392d] group-hover:translate-x-0.5 transition-transform duration-200"
                  strokeWidth={2.5}
                />
              </span>
            </button>

            {/* Skip intro ghost */}
            <button
              type="button"
              className="text-[13px] font-medium text-white/25 hover:text-white/45 transition-colors px-2 py-1"
            >
              Skip intro
            </button>
          </motion.div>
        )}

        {/* BOTTOM MODULE STRIP */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.34 }}
          className="w-full mt-4 pt-4 border-t border-white/[0.07] flex items-center gap-3"
        >
          {/* ⚡ Icon */}
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#e8392d] to-[#b82c22] flex items-center justify-center flex-shrink-0 shadow-[0_0_14px_rgba(232,57,45,0.35)]">
            <Zap className="w-3.5 h-3.5 text-white" strokeWidth={2.5} fill="white" />
          </div>

          <span className="text-[12px] font-medium text-white/30">Sales Fundamentals</span>

          <div className="w-px h-3.5 bg-white/10" />

          {/* Progress bar + count */}
          <div className="flex items-center gap-2">
            <div className="w-20 h-0.5 rounded-full bg-white/8 overflow-hidden">
              <div className="h-full w-[11%] rounded-full bg-gradient-to-r from-[#e8392d] to-[#e8392d]/50" />
            </div>
            <span className="text-[10px] font-bold text-white/25">1/9 done</span>
          </div>

          <div className="w-px h-3.5 bg-white/10" />

          <span className="text-[12px] font-bold text-white/45 ml-auto">Product HQ</span>
        </motion.div>

      </div>
    </div>
  );
}