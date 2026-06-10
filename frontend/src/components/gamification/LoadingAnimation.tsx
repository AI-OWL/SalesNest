'use client';

/**
 * Simple Loading Animation
 * 
 * A clean, minimal loading animation for app initialization
 */
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

interface LoadingAnimationProps {
  isLoading: boolean;
  onComplete?: () => void;
  className?: string;
}

export function LoadingAnimation({ isLoading, onComplete, className }: LoadingAnimationProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (!isLoading) {
      // Wait a moment before starting fade out
      const timer = setTimeout(() => {
        setIsVisible(false);
        // Call onComplete after fade out animation completes
        setTimeout(() => {
          onComplete?.();
        }, 500);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isLoading, onComplete]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: 'easeInOut' }}
          className={cn(
            'fixed inset-0 z-[9999] flex items-center justify-center',
            'bg-background',
            className
          )}
        >
          <div className="flex flex-col items-center justify-center space-y-6">
            {/* Simple Spinner */}
            <div className="relative w-12 h-12">
              <motion.div
                className="absolute inset-0 border-4 border-primary/20 rounded-full"
              />
              <motion.div
                className="absolute inset-0 border-4 border-transparent border-t-emerald-500 rounded-full"
                animate={{ rotate: 360 }}
                transition={{
                  duration: 1,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              />
            </div>

            {/* Loading Text */}
            <motion.p
              className="text-lg font-medium text-foreground/80"
              animate={{
                opacity: [0.5, 1, 0.5],
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              {isLoading ? 'Loading...' : 'Ready!'}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
