'use client';

import { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';

export default function HatchSetupLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <HatchAdminShell>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="sn-dashboard not-italic font-sans flex w-full flex-col rounded-2xl border border-border bg-card px-6 pb-6 pt-5 shadow-sm sm:px-8 sm:pb-8 sm:pt-6 dark:border-white/[0.08] dark:bg-[var(--sn-bg-card)] dark:shadow-none"
            >
              {children}
            </motion.div>
          </HatchAdminShell>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
