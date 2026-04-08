'use client';

import { usePathname } from 'next/navigation';
import { AppLegalDisclaimer } from '@/components/layout/AppLegalDisclaimer';

/** Hides the global legal footer on Hatch surfaces (full-bleed training admin UX). */
export function ConditionalAppLegalDisclaimer() {
  const pathname = usePathname() ?? '';
  if (pathname.startsWith('/hatch')) return null;
  return <AppLegalDisclaimer />;
}
