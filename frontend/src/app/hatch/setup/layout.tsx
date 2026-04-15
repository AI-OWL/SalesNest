'use client';

import { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';

export default function HatchSetupLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <HatchAdminShell>
            <HatchLeadLibraryPageChrome className="mx-auto w-full max-w-6xl">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="flex w-full flex-col px-4 pb-8 pt-6 font-sans not-italic sm:px-6 sm:pb-10 sm:pt-8"
              >
                {children}
              </motion.div>
            </HatchLeadLibraryPageChrome>
          </HatchAdminShell>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
