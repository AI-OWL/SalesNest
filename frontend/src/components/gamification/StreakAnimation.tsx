'use client';

/**
 * Streak Animation Component
 * 
 * Animated popup that appears when streak is updated
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StreakAnimationProps {
  days: number;
  previousDays?: number;
  onComplete?: () => void;
  className?: string;
}

export function StreakAnimation({ 
  days, 
  previousDays = 0,
  onComplete, 
  className 
}: StreakAnimationProps) {
  const [isVisible, setIsVisible] = useState(true);
  const streakIncreased = days > previousDays;

  useEffect(() => {
    if (!streakIncreased) {
      setIsVisible(false);
      setTimeout(() => onComplete?.(), 100);
      return;
    }

    // Hide notification after 3 seconds
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => {
        onComplete?.();
      }, 600); // Wait for exit animation
    }, 3000);

    return () => clearTimeout(timer);
  }, [streakIncreased, onComplete]);

  if (!streakIncreased) return null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: -100, scale: 0.3, rotate: -10 }}
          animate={{ 
            opacity: 1, 
            y: 0, 
            scale: 1,
            rotate: 0,
          }}
          exit={{ 
            opacity: 0, 
            y: -30, 
            scale: 0.8,
            rotate: 5,
          }}
          transition={{
            type: 'spring',
            stiffness: 400,
            damping: 25,
            mass: 0.8,
          }}
          className={cn(
            'fixed top-32 left-1/2 -translate-x-1/2 z-[100]',
            'relative',
            className
          )}
        >
          {/* Main notification card */}
          <motion.div
            className={cn(
              'relative overflow-hidden',
              'bg-gradient-to-br from-warning via-orange-500 to-red-500',
              'rounded-3xl shadow-2xl',
              'border-2 border-white/30',
              'px-8 py-5',
              'backdrop-blur-md',
              'min-w-[280px]'
            )}
            animate={{
              boxShadow: [
                '0 20px 60px hsl(var(--streak) / 0.3)',
                '0 20px 60px hsl(var(--streak) / 0.6)',
                '0 20px 60px hsl(var(--streak) / 0.3)',
              ],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            {/* Pulsing glow effect */}
            <motion.div
              className="absolute inset-0 bg-gradient-to-br from-yellow-400/20 via-orange-400/20 to-red-400/20 rounded-3xl"
              animate={{
                opacity: [0.3, 0.6, 0.3],
                scale: [1, 1.05, 1],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />

            <div className="relative flex items-center gap-4 text-white z-10">
              {/* Animated Flame Icon */}
              <motion.div
                className="relative"
                animate={{
                  rotate: [0, 10, -10, 0],
                  scale: [1, 1.2, 1],
                }}
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              >
                <Flame className="w-10 h-10 text-yellow-300 drop-shadow-2xl" />
                {/* Fire particles */}
                {[...Array(5)].map((_, i) => (
                  <motion.div
                    key={i}
                    className="absolute inset-0"
                    animate={{
                      y: [0, -15, 0],
                      opacity: [0.5, 1, 0.5],
                      scale: [0.8, 1.2, 0.8],
                    }}
                    transition={{
                      duration: 1,
                      repeat: Infinity,
                      delay: i * 0.2,
                      ease: 'easeInOut',
                    }}
                  >
                    <div
                      className="w-2 h-2 bg-yellow-400 rounded-full absolute"
                      style={{
                        top: '50%',
                        left: '50%',
                        transform: `translate(-50%, -50%) translateY(${i * 5}px) translateX(${(i - 2) * 8}px)`,
                      }}
                    />
                  </motion.div>
                ))}
              </motion.div>

              {/* Streak Amount */}
              <div className="flex flex-col">
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 500,
                    damping: 20,
                    delay: 0.1,
                  }}
                  className="flex items-baseline gap-2"
                >
                  <motion.span
                    className="text-5xl font-black drop-shadow-2xl bg-gradient-to-b from-yellow-200 to-yellow-400 bg-clip-text text-transparent"
                    animate={{
                      scale: [1, 1.2, 1],
                    }}
                    transition={{
                      duration: 0.5,
                      delay: 0.2,
                    }}
                  >
                    {days}
                  </motion.span>
                  <motion.span
                    className="text-2xl font-bold opacity-90"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 0.9, x: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    day{days !== 1 ? 's' : ''}
                  </motion.span>
                </motion.div>
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                  className="text-sm font-semibold opacity-90 mt-1 text-yellow-100"
                >
                  Streak maintained! 🔥
                </motion.p>
              </div>
            </div>

            {/* Fire particle effects */}
            <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
              {[...Array(15)].map((_, i) => {
                const angle = (i / 15) * 360;
                const distance = 80 + Math.random() * 40;
                const colors = ['#FCD34D', '#FBBF24', '#F59E0B', '#EF4444', '#F97316'];
                const color = colors[Math.floor(Math.random() * colors.length)];
                
                return (
                  <motion.div
                    key={i}
                    className="absolute w-2 h-2 rounded-full"
                    style={{
                      backgroundColor: color,
                      left: '50%',
                      top: '50%',
                    }}
                    initial={{
                      x: 0,
                      y: 0,
                      opacity: 1,
                      scale: 1,
                    }}
                    animate={{
                      x: Math.cos((angle * Math.PI) / 180) * distance,
                      y: Math.sin((angle * Math.PI) / 180) * distance,
                      opacity: [1, 1, 0],
                      scale: [1, 1.5, 0],
                    }}
                    transition={{
                      duration: 1.5,
                      delay: i * 0.05,
                      ease: 'easeOut',
                    }}
                  />
                );
              })}
            </div>

            {/* Shimmer effect */}
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
              initial={{ x: '-100%' }}
              animate={{ x: '200%' }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                repeatDelay: 2,
                ease: 'easeInOut',
              }}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

