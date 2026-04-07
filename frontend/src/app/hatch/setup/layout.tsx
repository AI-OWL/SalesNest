'use client';

import { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { HatchAdminShell } from '@/components/hatch/HatchAdminShell';
import { HatchSetupProgressBar } from '@/components/hatch/HatchSetupProgressBar';
import { HatchSetupBackButton } from '@/components/hatch/HatchSetupBackButton';

export default function HatchSetupLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <HatchAdminShell>
            <div className="max-w-4xl">
              <HatchSetupBackButton />
              <div className="mb-6">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Hatch setup
                </p>
                <h1 className="text-2xl font-bold text-foreground tracking-tight mt-1">
                  Train your team in minutes
                </h1>
                <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                  Auto-save on each step. Resume anytime from the overview or this wizard.
                </p>
              </div>
              <HatchSetupProgressBar />
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="mt-6"
              >
                {children}
              </motion.div>
            </div>
          </HatchAdminShell>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
