'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, Target, Handshake } from 'lucide-react';
import type { ConceptBlock } from '../../types';
import { cn } from '@/lib/utils';

const CONCEPT_ICONS = [Lightbulb, Target, Handshake];

interface ConceptCardProps {
  block: ConceptBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ConceptCard({ block, isCompleted, onMarkComplete, darkMode = false }: ConceptCardProps) {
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
      const pct = max <= 0 ? (scrollTop > 0 ? 100 : 0) : Math.min(100, Math.round((scrollTop / max) * 100));
      setReadingProgress(pct);
    };
    onScroll();
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, [body, list.length]);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border backdrop-blur-xl',
        darkMode
          ? 'bg-[hsl(220_30%_10%_/_0.65)] border-teal-400/20 shadow-xl'
          : 'bg-card/80 border-border shadow-lg'
      )}
    >
      {/* Reading progress */}
      <div className="relative z-10 px-6 sm:px-8 pt-5 pb-2 border-b border-white/5">
        <p className="text-sm text-foreground mb-2">Reading Progress: {readingProgress}%</p>
        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-teal-400"
            initial={{ width: 0 }}
            animate={{ width: `${readingProgress}%` }}
            transition={{ type: 'tween', duration: 0.3 }}
          />
        </div>
      </div>

      {/* Title */}
      <div className="relative z-10 px-6 sm:px-8 pt-6">
        <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-[1.35]">
          {block.title}
        </h2>
      </div>

      {/* Scrollable content */}
      <div
        ref={contentRef}
        className="relative z-10 px-6 sm:px-8 py-4 max-h-[50vh] overflow-y-auto"
      >
        {body && (
          <p className="text-sm text-foreground/90 leading-loose mb-4">{body}</p>
        )}
        <ul className="space-y-4">
          {list.map((item, i) => {
            const Icon = CONCEPT_ICONS[i % CONCEPT_ICONS.length];
            return (
              <li key={i} className="flex items-start gap-3">
                <span
                  className={cn(
                    'shrink-0 w-10 h-10 rounded-lg flex items-center justify-center',
                    darkMode ? 'border border-white/20 text-foreground' : 'border border-border text-foreground'
                  )}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.5} />
                </span>
                <p className="text-sm text-foreground leading-loose pt-1.5">{item}</p>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Footer: Mark as Read + Estimated time */}
      <div className="relative z-10 px-6 sm:px-8 py-4 flex items-center justify-between gap-4 border-t border-white/5">
        <button
          type="button"
          onClick={onMarkComplete}
          className={cn(
            'rounded-xl px-6 py-2.5 font-semibold text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            darkMode
              ? 'bg-primary text-primary-foreground shadow-[0_0_12px_hsl(var(--primary)/0.4)] hover:opacity-90'
              : 'bg-primary text-primary-foreground hover:opacity-90'
          )}
        >
          Mark as Read
        </button>
        <span className="text-xs text-muted-foreground">Estimated time: 5 mins</span>
      </div>
    </div>
  );
}
