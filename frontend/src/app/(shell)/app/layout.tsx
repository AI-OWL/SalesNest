import { Suspense, type ReactNode } from 'react';
import { RevenueShell } from '@/features/revenue/shared';

export default function RepAppLayout({ children }: { children: ReactNode }) {
  return <RevenueShell><Suspense fallback={null}>{children}</Suspense></RevenueShell>;
}
