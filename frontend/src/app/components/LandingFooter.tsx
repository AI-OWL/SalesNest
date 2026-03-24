'use client';

import { SalesNestLogo } from '@/components/layout/SalesNestLogo';

export function LandingFooter() {
  return (
    <footer className="border-t border-border py-8 px-6">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <SalesNestLogo className="h-6 w-auto" />
        <p className="text-sm text-muted-foreground">
          &copy; 2026 SalesNest
        </p>
      </div>
    </footer>
  );
}
