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
              className="flex w-full flex-col rounded-xl border border-border bg-card px-6 pb-8 pt-6 font-sans not-italic shadow-sm sm:px-8 sm:pb-8 sm:pt-8"
            >
              {children}
            </motion.div>
          </HatchAdminShell>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
