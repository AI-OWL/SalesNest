'use client';

/**
 * Egg Hatching Animation
 * 
 * Shows an egg that breaks open, revealing a cute chicken when all APIs are loaded
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EggHatchingAnimationProps {
  isLoading: boolean;
  onComplete?: () => void;
  className?: string;
}

export function EggHatchingAnimation({ isLoading, onComplete, className }: EggHatchingAnimationProps) {
  const [stage, setStage] = useState<'egg' | 'cracking' | 'hatching' | 'complete'>('egg');
  const [showChicken, setShowChicken] = useState(false);

  useEffect(() => {
    if (!isLoading && stage === 'egg') {
      // Start cracking animation after a brief pause
      setTimeout(() => setStage('cracking'), 800);
    }
  }, [isLoading, stage]);

  useEffect(() => {
    if (stage === 'cracking') {
      // Show hatching after crack
      setTimeout(() => setStage('hatching'), 1000);
    }
  }, [stage]);

  useEffect(() => {
    if (stage === 'hatching') {
      // Show chicken
      setTimeout(() => {
        setShowChicken(true);
        setTimeout(() => {
          setStage('complete');
          setTimeout(() => {
            onComplete?.();
          }, 800);
        }, 1500);
      }, 400);
    }
  }, [stage, onComplete]);

  if (stage === 'complete') return null;

  return (
    <div className={cn('fixed inset-0 z-[9999] flex items-center justify-center bg-gradient-surface', className)}>
      <div className="relative">
        {/* Egg */}
        <AnimatePresence mode="wait">
          <motion.div
              key="egg"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ 
                scale: stage === 'cracking' || stage === 'hatching' ? [1, 1.15, 1] : 1,
                opacity: 1,
                rotate: stage === 'cracking' ? [0, -8, 8, -8, 0] : 0,
              }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{
                scale: { 
                  duration: 0.4, 
                  repeat: stage === 'cracking' ? 3 : 0, 
                  repeatType: 'reverse' 
                },
                rotate: { 
                  duration: 0.6, 
                  repeat: stage === 'cracking' ? 2 : 0,
                  ease: 'easeInOut'
                },
              }}
              className="relative"
            >
              {/* Egg shell */}
              <div className="relative w-40 h-48">
                {/* Main egg body with gradient */}
                <div className="absolute inset-0 bg-gradient-to-b from-yellow-50 via-yellow-100 to-yellow-200 rounded-full border-4 border-yellow-300 shadow-2xl" />
                <div className="absolute inset-0 bg-gradient-to-b from-yellow-100/50 to-transparent rounded-full" />
                
                {/* Cracks */}
                {stage === 'cracking' || stage === 'hatching' ? (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                      className="absolute inset-0"
                    >
                      <svg className="w-full h-full" viewBox="0 0 100 120" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))' }}>
                        {/* Main vertical crack */}
                        <motion.path
                          d="M 50 15 Q 48 35, 50 55 Q 52 75, 50 95 Q 48 110, 50 120"
                          stroke="#8B4513"
                          strokeWidth="2.5"
                          fill="none"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.6 }}
                        />
                        {/* Left branch crack */}
                        <motion.path
                          d="M 50 40 Q 35 45, 30 50"
                          stroke="#8B4513"
                          strokeWidth="2"
                          fill="none"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.5, delay: 0.2 }}
                        />
                        {/* Right branch crack */}
                        <motion.path
                          d="M 50 40 Q 65 45, 70 50"
                          stroke="#8B4513"
                          strokeWidth="2"
                          fill="none"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.5, delay: 0.3 }}
                        />
                        {/* Bottom cracks */}
                        <motion.path
                          d="M 50 80 Q 40 90, 35 100"
                          stroke="#8B4513"
                          strokeWidth="1.5"
                          fill="none"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.4, delay: 0.4 }}
                        />
                        <motion.path
                          d="M 50 80 Q 60 90, 65 100"
                          stroke="#8B4513"
                          strokeWidth="1.5"
                          fill="none"
                          strokeLinecap="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.4, delay: 0.5 }}
                        />
                      </svg>
                    </motion.div>
                  </>
                ) : null}

                {/* Chicken peeking out - CUTER VERSION */}
                {showChicken && (
                  <motion.div
                    initial={{ y: 30, opacity: 0, scale: 0.3 }}
                    animate={{ y: -15, opacity: 1, scale: 1 }}
                    transition={{ 
                      type: 'spring',
                      stiffness: 150,
                      damping: 12,
                      delay: 0.3,
                    }}
                    className="absolute -top-12 left-1/2 -translate-x-1/2 z-10"
                  >
                    {/* Cute Chicken */}
                    <div className="relative">
                      {/* Head - larger and rounder */}
                      <motion.div
                        animate={{ 
                          rotate: [0, -5, 5, -5, 0],
                          scale: [1, 1.05, 1]
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: 'easeInOut'
                        }}
                        className="w-20 h-20 bg-gradient-to-b from-yellow-300 via-yellow-200 to-yellow-300 rounded-full border-3 border-yellow-400 shadow-xl relative"
                      >
                        {/* Cheeks - cute blush effect */}
                        <div className="absolute top-1/2 left-2 w-4 h-4 bg-pink-300/60 rounded-full blur-sm" />
                        <div className="absolute top-1/2 right-2 w-4 h-4 bg-pink-300/60 rounded-full blur-sm" />
                        
                        {/* Eye - bigger and cuter */}
                        <motion.div
                          animate={{ scale: [1, 1.2, 1] }}
                          transition={{ duration: 2, repeat: Infinity }}
                          className="absolute top-4 left-1/3 w-3 h-3 bg-black rounded-full"
                        >
                          {/* Eye shine */}
                          <div className="absolute top-0.5 left-0.5 w-1 h-1 bg-card rounded-full" />
                        </motion.div>
                        
                        {/* Beak - cute orange triangle */}
                        <motion.div
                          animate={{ y: [0, -2, 0] }}
                          transition={{ duration: 1.5, repeat: Infinity }}
                          className="absolute bottom-3 left-1/2 -translate-x-1/2 w-5 h-4 bg-gradient-to-b from-orange-400 to-orange-500 rounded-full shadow-md"
                        />
                        
                        {/* Comb - cute red wavy comb */}
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                          {[0, 1, 2, 3].map((i) => (
                            <motion.div
                              key={i}
                              initial={{ scale: 0, y: -5 }}
                              animate={{ 
                                scale: 1, 
                                y: 0,
                                rotate: [-5 + i * 3, 5 - i * 3, -5 + i * 3]
                              }}
                              transition={{ 
                                delay: 0.5 + i * 0.1, 
                                type: 'spring',
                                stiffness: 200,
                                rotate: {
                                  duration: 2,
                                  repeat: Infinity,
                                  ease: 'easeInOut'
                                }
                              }}
                              className="w-3 h-6 bg-gradient-to-b from-red-500 to-red-600 rounded-t-full shadow-sm"
                              style={{ transform: `translateX(${(i - 1.5) * 6}px)` }}
                            />
                          ))}
                        </div>
                        
                        {/* Wattle - cute red wattle */}
                        <motion.div
                          animate={{ 
                            scale: [1, 1.1, 1],
                            y: [0, 2, 0]
                          }}
                          transition={{ 
                            duration: 1.8, 
                            repeat: Infinity,
                            ease: 'easeInOut'
                          }}
                          className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-2 w-4 h-3 bg-red-500 rounded-full shadow-sm"
                        />
                      </motion.div>
                      
                      {/* Body - peeking out from egg */}
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.6, type: 'spring' }}
                        className="absolute top-16 left-1/2 -translate-x-1/2 w-16 h-12 bg-gradient-to-b from-yellow-200 to-yellow-300 rounded-full border-2 border-yellow-400 shadow-lg"
                      />
                      
                      {/* Wings - cute flapping wings */}
                      <motion.div
                        animate={{ 
                          rotate: [0, 15, 0],
                          x: [-2, 2, -2]
                        }}
                        transition={{ 
                          duration: 1.5, 
                          repeat: Infinity,
                          ease: 'easeInOut'
                        }}
                        className="absolute top-18 left-2 w-6 h-8 bg-gradient-to-b from-yellow-300 to-yellow-400 rounded-full shadow-md"
                      />
                      <motion.div
                        animate={{ 
                          rotate: [0, -15, 0],
                          x: [2, -2, 2]
                        }}
                        transition={{ 
                          duration: 1.5, 
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: 0.1
                        }}
                        className="absolute top-18 right-2 w-6 h-8 bg-gradient-to-b from-yellow-300 to-yellow-400 rounded-full shadow-md"
                      />
                    </div>
                  </motion.div>
                )}

                {/* Sparkles when hatching */}
                {stage === 'hatching' && (
                  <div className="absolute inset-0 overflow-visible pointer-events-none">
                    {[...Array(12)].map((_, i) => {
                      const angle = (i / 12) * 360;
                      const distance = 80 + Math.random() * 40;
                      const sparkleColors = [
                        '#FCD34D', '#FBBF24', '#F59E0B',  // Golden sparkles (keep warm)
                        'hsl(var(--primary))',
                        'hsl(var(--secondary))',
                      ];
                      const color = sparkleColors[Math.floor(Math.random() * sparkleColors.length)];
                      
                      return (
                        <motion.div
                          key={i}
                          initial={{ 
                            x: 0, 
                            y: 0, 
                            opacity: 0, 
                            scale: 0,
                            rotate: 0
                          }}
                          animate={{
                            x: Math.cos((angle * Math.PI) / 180) * distance,
                            y: Math.sin((angle * Math.PI) / 180) * distance,
                            opacity: [0, 1, 1, 0],
                            scale: [0, 1.5, 1, 0],
                            rotate: 360,
                          }}
                          transition={{
                            duration: 1.5,
                            delay: i * 0.08,
                            ease: 'easeOut',
                          }}
                          className="absolute top-1/2 left-1/2"
                        >
                          <Sparkles className="w-5 h-5" style={{ color }} />
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
          </motion.div>
        </AnimatePresence>

        {/* Loading text */}
        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute -bottom-16 left-1/2 -translate-x-1/2 text-center"
          >
            <motion.p
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="text-xl font-semibold text-foreground"
            >
              Loading...
            </motion.p>
          </motion.div>
        )}

        {/* Success message when hatched */}
        {stage === 'hatching' && showChicken && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.8, type: 'spring' }}
            className="absolute -bottom-16 left-1/2 -translate-x-1/2 text-center"
          >
            <motion.p
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 1, repeat: Infinity }}
              className="text-2xl font-bold bg-gradient-to-r from-primary via-secondary to-primary bg-clip-text text-transparent"
            >
              Ready! 🎉
            </motion.p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
