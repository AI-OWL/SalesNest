'use client';

import { type ReactNode } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';

export default function HatchPlacementLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell>
        <SnHatchPageCanvas>{children}</SnHatchPageCanvas>
      </AppShell>
    </ProtectedRoute>
  );
}
