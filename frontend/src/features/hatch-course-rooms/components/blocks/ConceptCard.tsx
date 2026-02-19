'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, Target, Handshake, Clock, CheckCheck } from 'lucide-react';
import type { ConceptBlock } from '../../types';
import { cn } from '@/lib/utils';

const CONCEPT_ICONS = [Lightbulb, Target, Handshake];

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
  const { body, concepts } = block.content;
  const list = concepts ?? [];
  const contentRef = useRef<HTMLDivElement>(null);
  const [readingProgress, setReadingProgress] = useState(0);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const max = scrollHeight - clientHeight;
      const pct =
        max <= 0
          ? scrollTop > 0
            ? 100
            : 0
          : Math.min(100, Math.round((scrollTop / max) * 100));
      setReadingProgress(pct);
    };
    onScroll();
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, [body, list.length]);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border',
        'bg-[#0f1322]',
        'border-[#e8392d]/30',
        'shadow-[0_0_0_1px_rgba(232,57,45,0.06),0_32px_80px_rgba(0,0,0,0.6)]',
      )}
    >
      {/* Top-edge red glow line */}
      <div className="absolute top-0 left-16 right-16 h-px bg-gradient-to-r from-transparent via-[#e8392d]/50 to-transparent pointer-events-none" />

      {/* Background radial glow */}
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[500px] h-64
                      bg-[radial-gradient(ellipse,rgba(232,57,45,0.06)_0%,transparent_70%)]
                      pointer-events-none" />

      {/* Scan-line animation — add to tailwind.config keyframes:
          scan: { '0%': { top:'0%', opacity:'0' }, '5%': { opacity:'1' },
                  '95%': { opacity:'1' }, '100%': { top:'100%', opacity:'0' } }
          animation: { scan: 'scan 6s linear infinite' }                       */}
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/20 to-transparent
                      pointer-events-none animate-[scan_6s_linear_infinite]" />

      {/* ── READING PROGRESS BAR ── */}
      <div className="relative z-10 px-8 sm:px-10 pt-6 pb-4 border-b border-white/[0.06]">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[10px] font-bold tracking-[0.18em] uppercase text-teal-400/80">
            Reading Progress
          </span>
          <span className="text-[11px] font-bold tabular-nums text-teal-400">
            {readingProgress}%
          </span>
        </div>

        {/* Track */}
        <div className="relative h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
          {/* Fill */}
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-teal-400 to-teal-300"
            initial={{ width: 0 }}
            animate={{ width: `${readingProgress}%` }}
            transition={{ type: 'tween', duration: 0.35 }}
          />
          {/* Shimmer on fill */}
          {readingProgress > 0 && (
            <motion.div
              className="absolute inset-y-0 w-8 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              animate={{ left: ['0%', '100%'] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
            />
          )}
        </div>
      </div>

      {/* ── TITLE ── */}
      <div className="relative z-10 px-8 sm:px-10 pt-7 pb-1">
        <p className="text-[10px] font-bold tracking-[0.16em] uppercase text-white/20 mb-2">
          Concept
        </p>
        <h2
          className="font-extrabold leading-[1.1] tracking-tight"
          style={{ fontSize: 'clamp(22px, 3vw, 32px)' }}
        >
          <span className="text-white">{block.title}</span>
        </h2>
      </div>

      {/* ── SCROLLABLE BODY ── */}
      <div
        ref={contentRef}
        className="relative z-10 px-8 sm:px-10 py-6 max-h-[50vh] overflow-y-auto
                   scrollbar-thin scrollbar-track-transparent
                   scrollbar-thumb-white/10 hover:scrollbar-thumb-white/20"
      >
        {/* Body copy */}
        {body && (
          <p className="text-[14px] leading-[1.85] text-white/45 mb-7">
            {body}
          </p>
        )}

        {/* Concept list */}
        {list.length > 0 && (
          <ul className="flex flex-col gap-3">
            {list.map((item, i) => {
              const Icon = CONCEPT_ICONS[i % CONCEPT_ICONS.length];
              return (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.07 }}
                  className={cn(
                    'group flex items-start gap-4 p-4 rounded-xl',
                    'border border-white/[0.06] bg-white/[0.025]',
                    'transition-all duration-200',
                    'hover:border-teal-400/25 hover:bg-teal-400/[0.04]',
                  )}
                >
                  {/* Icon badge */}
                  <div
                    className={cn(
                      'flex-shrink-0 w-9 h-9 rounded-lg',
                      'flex items-center justify-center',
                      'border border-white/10 bg-white/[0.04]',
                      'group-hover:border-teal-400/30 group-hover:bg-teal-400/[0.08]',
                      'transition-all duration-200',
                    )}
                  >
                    <Icon
                      className="w-4 h-4 text-white/30 group-hover:text-teal-400 transition-colors duration-200"
                      strokeWidth={1.5}
                    />
                  </div>

                  {/* Item text */}
                  <p className="flex-1 text-[13.5px] leading-[1.75] text-white/50
                                group-hover:text-white/70 transition-colors duration-200 pt-0.5">
                    {item}
                  </p>

                  {/* Index */}
                  <span className="flex-shrink-0 text-[10px] font-bold tabular-nums
                                   text-white/15 group-hover:text-teal-400/40
                                   transition-colors duration-200 pt-1">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ── FOOTER ── */}
      <div
        className="relative z-10 px-8 sm:px-10 py-5
                   border-t border-white/[0.07]
                   flex items-center justify-between gap-4"
      >
        {/* Mark as Read CTA */}
        <button
          type="button"
          onClick={onMarkComplete}
          className={cn(
            'group relative inline-flex items-center gap-2.5',
            'px-6 py-2.5 rounded-full',
            'text-[13px] font-bold',
            'transition-all duration-200',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e8392d]/50',
            isCompleted
              ? [
                  'border-2 border-teal-400/50 bg-teal-400/[0.08] text-teal-400',
                  'cursor-default pointer-events-none',
                ]
              : [
                  'border-2 border-[#e8392d]/60 bg-transparent text-[#e8392d]',
                  'hover:border-[#e8392d]',
                  'hover:shadow-[0_0_0_3px_rgba(232,57,45,0.12),0_0_24px_rgba(232,57,45,0.2)]',
                  'hover:-translate-y-0.5',
                ],
          )}
        >
          {/* Hover fill */}
          {!isCompleted && (
            <div className="absolute inset-0 rounded-full bg-[#e8392d]/0 group-hover:bg-[#e8392d]/[0.06] transition-colors duration-200" />
          )}

          <CheckCheck
            className={cn(
              'relative w-4 h-4',
              isCompleted ? 'text-teal-400' : 'text-[#e8392d]',
            )}
            strokeWidth={2}
          />
          <span className="relative">
            {isCompleted ? 'Marked as Read' : 'Mark as Read'}
          </span>
        </button>

        {/* Estimated time */}
        <div className="flex items-center gap-1.5 text-white/25">
          <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span className="text-[11px] font-medium">Estimated time: 5 mins</span>
        </div>
      </div>
    </div>
  );
}