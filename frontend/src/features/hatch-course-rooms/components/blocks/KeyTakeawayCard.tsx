'use client';

import { motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';
import type { KeyTakeawayBlock } from '../../types';

interface KeyTakeawayCardProps {
  block: KeyTakeawayBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function KeyTakeawayCard({ block, isCompleted, onMarkComplete, darkMode = false }: KeyTakeawayCardProps) {
  const { headline, body } = block.content;

  return (
    <div className="premium-immersive-bg rounded-3xl overflow-hidden relative max-w-3xl mx-auto">
      <div className="absolute top-0 right-0 text-[20rem] opacity-[0.06] pointer-events-none select-none animate-premium-float">
        💡
      </div>
      <div className="absolute bottom-0 left-0 text-[16rem] opacity-[0.05] pointer-events-none select-none animate-premium-float" style={{ animationDelay: '1.5s' }}>
        💡
      </div>
      <div className="relative z-10 py-10 sm:py-14 px-6 sm:px-10 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-6 rounded-full bg-primary/20 backdrop-blur-xl flex items-center justify-center shadow-xl animate-premium-float"
        >
          <Lightbulb className="w-10 h-10 sm:w-12 sm:h-12 text-primary" />
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-xl sm:text-2xl md:text-3xl font-extrabold text-foreground mb-3 leading-snug"
        >
          {headline}
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-base sm:text-lg text-muted-foreground max-w-xl mx-auto mb-8 leading-relaxed"
        >
          {body}
        </motion.p>

        {!isCompleted && (
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            type="button"
            onClick={onMarkComplete}
            className="bg-card text-card-foreground font-semibold text-base px-8 py-3 rounded-full shadow-lg hover:-translate-y-0.5 transition-all duration-300 border border-border"
          >
            Continue learning →
          </motion.button>
        )}
      </div>
    </div>
  );
}
