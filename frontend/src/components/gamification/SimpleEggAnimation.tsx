'use client';

/**
 * Simple Egg Animation (Duolingo-style)
 * 
 * Simple horizontal chicken flying out from egg after data is loaded
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

interface SimpleEggAnimationProps {
  isLoading: boolean;
  onComplete?: () => void;
  className?: string;
}

export function SimpleEggAnimation({ isLoading, onComplete, className }: SimpleEggAnimationProps) {
  const [stage, setStage] = useState<'egg' | 'cracking' | 'flying' | 'complete'>('egg');
  const [showChicken, setShowChicken] = useState(false);

  useEffect(() => {
    if (!isLoading && stage === 'egg') {
      // Start cracking after a brief pause
      setTimeout(() => setStage('cracking'), 500);
    }
  }, [isLoading, stage]);

  useEffect(() => {
    if (stage === 'cracking') {
      // Show chicken and start flying
      setTimeout(() => {
        setShowChicken(true);
        setStage('flying');
      }, 600);
    }
  }, [stage]);

  useEffect(() => {
    if (stage === 'flying') {
      // Complete animation after chicken flies away
      setTimeout(() => {
        setStage('complete');
        setTimeout(() => {
          onComplete?.();
        }, 300);
      }, 1200);
    }
  }, [stage, onComplete]);

  if (stage === 'complete') return null;

  return (
    <div className={cn('fixed inset-0 z-[9999] flex items-center justify-center bg-gradient-surface', className)}>
      <div className="relative">
        {/* Egg */}
        <AnimatePresence mode="wait">
          {stage !== 'complete' && (
            <motion.div
              key="egg"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ 
                scale: stage === 'cracking' ? [1, 1.1, 1] : 1,
                opacity: 1,
              }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{
                scale: { 
                  duration: 0.3, 
                  repeat: stage === 'cracking' ? 2 : 0, 
                  repeatType: 'reverse' 
                },
              }}
              className="relative"
            >
              {/* Simple egg */}
              <div className="relative w-32 h-40">
                {/* Egg body */}
                <div className="absolute inset-0 bg-gradient-to-b from-yellow-50 via-yellow-100 to-yellow-200 rounded-full border-3 border-yellow-300 shadow-xl" />
                
                {/* Simple crack line */}
                {stage === 'cracking' || stage === 'flying' ? (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.4 }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <div className="w-full h-0.5 bg-yellow-800/60" />
                  </motion.div>
                ) : null}

                {/* Simple chicken - horizontal flying out */}
                {showChicken && (
                  <motion.div
                    initial={{ x: 0, opacity: 0, scale: 0.5 }}
                    animate={{ 
                      x: 200, 
                      opacity: [0, 1, 1, 0],
                      scale: [0.5, 1, 1, 0.8],
                      rotate: [0, 10, -10, 0]
                    }}
                    transition={{ 
                      duration: 1.2,
                      ease: 'easeOut',
                    }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10"
                  >
                    {/* Simple chicken body */}
                    <div className="relative">
                      {/* Head */}
                      <div className="w-12 h-12 bg-gradient-to-b from-yellow-300 to-yellow-400 rounded-full border-2 border-yellow-500 shadow-lg">
                        {/* Eye */}
                        <div className="absolute top-2 left-3 w-2 h-2 bg-black rounded-full">
                          <div className="absolute top-0.5 left-0.5 w-0.5 h-0.5 bg-white rounded-full" />
                        </div>
                        {/* Beak */}
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-3 h-2 bg-orange-400 rounded-full" />
                        {/* Simple comb */}
                        <div className="absolute -top-1 left-1/2 -translate-x-1/2 flex gap-0.5">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className="w-1.5 h-3 bg-red-500 rounded-t-full"
                            />
                          ))}
                        </div>
                      </div>
                      {/* Body */}
                      <div className="absolute top-8 left-1/2 -translate-x-1/2 w-10 h-8 bg-gradient-to-b from-yellow-200 to-yellow-300 rounded-full border-2 border-yellow-400" />
                      {/* Wings - simple */}
                      <motion.div
                        animate={{ 
                          rotate: [0, 20, 0],
                        }}
                        transition={{ 
                          duration: 0.3, 
                          repeat: Infinity,
                          ease: 'easeInOut'
                        }}
                        className="absolute top-9 left-1 w-4 h-6 bg-yellow-300 rounded-full"
                      />
                      <motion.div
                        animate={{ 
                          rotate: [0, -20, 0],
                        }}
                        transition={{ 
                          duration: 0.3, 
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: 0.15
                        }}
                        className="absolute top-9 right-1 w-4 h-6 bg-yellow-300 rounded-full"
                      />
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading text */}
        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute -bottom-12 left-1/2 -translate-x-1/2 text-center"
          >
            <motion.p
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="text-lg font-semibold text-foreground"
            >
              Loading achievements...
            </motion.p>
          </motion.div>
        )}
      </div>
    </div>
  );
}

