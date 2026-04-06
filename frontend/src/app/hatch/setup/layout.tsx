'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowLeft, LayoutDashboard } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleProtectedRoute } from '@/components/auth/RoleProtectedRoute';
import { AppShell } from '@/components/layout';
import { HatchSetupProgressBar } from '@/components/hatch/HatchSetupProgressBar';
import { Button } from '@/components/ui/button';

export default function HatchSetupLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <RoleProtectedRoute requiredRoles={['owner', 'admin']} fallbackPath="/home">
        <AppShell>
          <div className="min-h-screen max-w-4xl mx-auto px-4 sm:px-6 py-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
              <Button variant="ghost" size="sm" asChild className="gap-2 -ml-2">
                <Link href="/hatch/dashboard">
                  <ArrowLeft className="h-4 w-4" />
                  Dashboard
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/hatch/admin/course">
                  <LayoutDashboard className="h-4 w-4 mr-1.5" />
                  Course editor
                </Link>
              </Button>
            </div>
            <div className="mb-6">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                Hatch setup
              </p>
              <h1 className="text-2xl font-bold text-foreground tracking-tight">
                Train your team in minutes
              </h1>
              <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                Auto-save on each step. Resume anytime from the dashboard or this wizard.
              </p>
            </div>
            <HatchSetupProgressBar />
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              {children}
            </motion.div>
          </div>
        </AppShell>
      </RoleProtectedRoute>
    </ProtectedRoute>
  );
}
