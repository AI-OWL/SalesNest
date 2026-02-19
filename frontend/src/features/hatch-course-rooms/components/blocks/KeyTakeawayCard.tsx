'use client';

import { motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { KeyTakeawayBlock } from '../../types';

/** Renders text with optional **bold** segments */
function withBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={i}>{p.slice(2, -2)}</strong>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

interface KeyTakeawayCardProps {
  block: KeyTakeawayBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function KeyTakeawayCard({ block, isCompleted, onMarkComplete, darkMode = false }: KeyTakeawayCardProps) {
  const { headline, body, points } = block.content;
  const hasPoints = points && points.length > 0;
  const firstPoint = hasPoints ? points[0] : body;
  const restPoints = hasPoints && points.length > 1 ? points.slice(1) : [];

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border backdrop-blur-xl w-full max-w-2xl',
        darkMode
          ? 'bg-[hsl(220_30%_10%_/_0.65)] border-teal-400/30 shadow-xl'
          : 'bg-card/80 border-border shadow-lg'
      )}
    >
      <div className="relative z-10 py-10 sm:py-12 px-7 sm:px-10">
        <motion.h2
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-2xl sm:text-3xl font-bold text-foreground mb-7 leading-[1.3] tracking-tight"
        >
          {headline}
        </motion.h2>

        {/* First point with teal lightbulb — icon aligned to first line */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="flex items-start gap-4 mb-6"
        >
          <span className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center bg-teal-400/15 border border-teal-400/40 text-teal-400 mt-0.5">
            <Lightbulb className="w-5 h-5" strokeWidth={1.5} />
          </span>
          <p className="text-base sm:text-lg text-foreground leading-relaxed pt-0.5">{withBold(firstPoint)}</p>
        </motion.div>

        {/* Bulleted list with teal bullets */}
        {restPoints.length > 0 && (
          <ul className="space-y-3.5 list-none pl-0">
            {restPoints.map((point, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: 0.1 + i * 0.05 }}
                className="flex items-start gap-3"
              >
                <span className="shrink-0 w-2 h-2 rounded-full bg-teal-400 mt-2.5" />
                <p className="text-base text-foreground leading-relaxed">{withBold(point)}</p>
              </motion.li>
            ))}
          </ul>
        )}

        {!isCompleted && (
          <motion.button
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            type="button"
            onClick={onMarkComplete}
            className={cn(
              'mt-10 font-semibold text-base px-8 py-4 rounded-xl transition-all duration-300 inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
              darkMode
                ? 'bg-primary text-primary-foreground hover:opacity-95 shadow-[0_0_20px_hsl(var(--primary)/0.35)]'
                : 'bg-primary text-primary-foreground hover:opacity-90'
            )}
          >
            Apply to Next Call
          </motion.button>
        )}
      </div>
    </div>
  );
}
