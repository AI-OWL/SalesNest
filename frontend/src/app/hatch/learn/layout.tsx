'use client';

import { Zap } from 'lucide-react';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

export default function HatchLearnLayout({ children }: HatchLearnLayoutProps) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-dashboard font-jakarta" style={{ color: '#2E1065' }}>
      {/* Grid pattern overlay - subtle */}
      <div className="pointer-events-none absolute inset-0 z-0 dashboard-grid" aria-hidden />

      {/* Header - frosted white glass */}
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/40 backdrop-blur-md shadow-purple-soft">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#7C3AED]">
              <Zap className="h-4 w-4 text-white" />
            </div>
            <span className="text-lg font-semibold" style={{ color: '#2E1065' }}>
              Hatch Onboarding
            </span>
          </div>
          {/* Course progress */}
          <div className="flex items-center gap-3 text-sm" style={{ color: '#2E1065' }}>
            <span className="opacity-80">Course Progress</span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-[#7C3AED]/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A78BFA] to-[#7C3AED] transition-all duration-500"
                style={{ width: '37%' }}
              />
            </div>
            <span className="font-medium">37%</span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-20 mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
