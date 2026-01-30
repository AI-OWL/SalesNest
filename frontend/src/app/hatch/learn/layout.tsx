'use client';

import { Zap } from 'lucide-react';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

export default function HatchLearnLayout({ children }: HatchLearnLayoutProps) {
  return (
    <div className="min-h-screen bg-background">
      {/* Minimal header - no sidebar/AppShell */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-4xl items-center px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Zap className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-lg font-semibold text-foreground">
              Hatch Onboarding
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
    </div>
  );
}
