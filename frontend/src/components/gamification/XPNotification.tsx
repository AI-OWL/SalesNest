'use client';

/**
 * XP Notification Component
 * 
 * Animated popup that appears when XP is awarded
 * Enhanced with dramatic animations and visual effects
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Zap, Trophy, Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface XPNotificationProps {
  xp: number;
  reason?: string;
  onComplete?: () => void;
  className?: string;
}

// Animated number counter with simple state
function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    const duration = 800; // 0.8 seconds
    const increment = end / (duration / 16); // 60fps

    const timer = setInterval(() => {
      start += increment;
      if (start >= end) {
        setDisplay(end);
        clearInterval(timer);
      } else {
        setDisplay(Math.floor(start));
      }
    }, 16);

    return () => clearInterval(timer);
  }, [value]);

  return <span>{display}</span>;
}

export function XPNotification({ xp, reason, onComplete, className }: XPNotificationProps) {
  const [isVisible, setIsVisible] = useState(true);
  const [showConfetti, setShowConfetti] = useState(true);

  useEffect(() => {
    // Show confetti for first 1.5 seconds
    const confettiTimer = setTimeout(() => {
      setShowConfetti(false);
    }, 1500);

    // Hide notification after 4 seconds
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => {
        onComplete?.();
      }, 600); // Wait for exit animation
    }, 4000);

    return () => {
      clearTimeout(timer);
      clearTimeout(confettiTimer);
    };
  }, [onComplete]);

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
            'fixed top-24 left-1/2 -translate-x-1/2 z-[100]',
            'relative',
            className
          )}
        >
          {/* Main notification card */}
          <motion.div
            className={cn(
              'relative overflow-hidden',
              'bg-gradient-to-br from-primary via-primary-hover to-secondary',
              'rounded-3xl shadow-2xl',
              'border-2 border-white/30',
              'px-8 py-5',
              'backdrop-blur-md',
              'min-w-[280px]'
            )}
            animate={{
              boxShadow: [
                '0 20px 60px hsl(var(--primary) / 0.3)',
                '0 20px 60px hsl(var(--primary) / 0.6)',
                '0 20px 60px hsl(var(--primary) / 0.3)',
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
              className="absolute inset-0 bg-gradient-to-br from-accent/20 via-primary/20 to-secondary/20 rounded-3xl"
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
              {/* Animated Sparkles Icon */}
              <motion.div
                className="relative"
                animate={{
                  rotate: [0, 360],
                  scale: [1, 1.3, 1],
                }}
                transition={{
                  rotate: {
                    duration: 2,
                    repeat: Infinity,
                    ease: 'linear',
                  },
                  scale: {
                    duration: 0.6,
                    repeat: Infinity,
                    repeatType: 'reverse',
                  },
                }}
              >
                <Sparkles className="w-8 h-8 text-yellow-300 drop-shadow-2xl" />
                {/* Rotating stars around sparkles */}
                {[...Array(3)].map((_, i) => (
                  <motion.div
                    key={i}
                    className="absolute inset-0"
                    animate={{
                      rotate: [0, 360],
                    }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: 'linear',
                      delay: i * 0.2,
                    }}
                  >
                    <Star
                      className="w-3 h-3 text-yellow-200 absolute"
                      style={{
                        top: '50%',
                        left: '50%',
                        transform: `translate(-50%, -50%) translateY(-20px) rotate(${i * 120}deg)`,
                      }}
                    />
                  </motion.div>
                ))}
              </motion.div>

              {/* XP Amount with counting animation */}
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
                    +<AnimatedNumber value={xp} />
                  </motion.span>
                  <motion.span
                    className="text-2xl font-bold opacity-90"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 0.9, x: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    XP
                  </motion.span>
                </motion.div>
                {reason && (
                  <motion.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="text-sm font-semibold opacity-90 mt-1 text-yellow-100"
                  >
                    {reason}
                  </motion.p>
                )}
              </div>

              {/* Trophy Icon for large XP */}
              {xp >= 50 && (
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ 
                    scale: 1, 
                    rotate: 0,
                    y: [0, -8, 0],
                  }}
                  transition={{
                    scale: {
                      type: 'spring',
                      stiffness: 400,
                      damping: 15,
                      delay: 0.2,
                    },
                    y: {
                      duration: 1.5,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    },
                  }}
                >
                  <Trophy className="w-7 h-7 text-yellow-300 drop-shadow-2xl" />
                </motion.div>
              )}
            </div>

            {/* Enhanced particle effects - confetti */}
            {showConfetti && (
              <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
                {[...Array(20)].map((_, i) => {
                  const angle = (i / 20) * 360;
                  const distance = 100 + Math.random() * 50;
                  const particleColors = [
                    'hsl(var(--primary))',
                    'hsl(var(--secondary))',
                    'hsl(var(--accent))',
                    'hsl(var(--success))',
                    'hsl(var(--warning))',
                  ];
                  const color = particleColors[Math.floor(Math.random() * particleColors.length)];
                  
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
                        rotate: 0,
                      }}
                      animate={{
                        x: Math.cos((angle * Math.PI) / 180) * distance,
                        y: Math.sin((angle * Math.PI) / 180) * distance,
                        opacity: [1, 1, 0],
                        scale: [1, 1.5, 0],
                        rotate: 360,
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
            )}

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

/**
 * XP Notification Manager
 * 
 * Global component that displays XP notifications
 */
interface XPNotificationManagerProps {
  notifications: Array<{ id: string; xp: number; reason?: string }>;
  onRemove: (id: string) => void;
}

export function XPNotificationManager({ notifications, onRemove }: XPNotificationManagerProps) {
  if (notifications.length === 0) return null;
  
  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none">
      <AnimatePresence mode="popLayout">
        {notifications.map((notification, index) => (
          <motion.div
            key={notification.id}
            initial={{ opacity: 0, y: -20, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            layout
          >
            <XPNotification
              xp={notification.xp}
              reason={notification.reason}
              onComplete={() => onRemove(notification.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

