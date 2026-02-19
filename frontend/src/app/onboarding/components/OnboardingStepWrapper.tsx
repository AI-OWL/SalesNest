'use client';

import { motion } from 'framer-motion';

interface OnboardingStepWrapperProps {
  children: React.ReactNode;
}

export function OnboardingStepWrapper({ children }: OnboardingStepWrapperProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
