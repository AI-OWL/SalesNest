'use client';

import { Zap, Moon, Sun } from 'lucide-react';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { darkMode, toggleDarkMode } = useHatchLearnTheme();

  return (
    <div
      className={`relative min-h-screen min-w-0 font-jakarta flex flex-col transition-colors overflow-hidden ${
        darkMode ? 'bg-gradient-to-br from-indigo-950 via-purple-950 to-pink-950' : 'bg-hatch-learn-light'
      }`}
    >
      {/* Dark mode: floating particles (sample UI style) */}
      {darkMode && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden>
          {[...Array(40)].map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-purple-400/30 rounded-full animate-float"
              style={{
                left: `${(i * 7 + 3) % 100}%`,
                top: `${(i * 11 + 5) % 100}%`,
                animationDelay: `${(i % 10) * 0.5}s`,
                animationDuration: `${15 + (i % 10)}s`,
              }}
            />
          ))}
        </div>
      )}
      {/* Background overlays — light only */}
      {!darkMode && (
        <>
          <div className="pointer-events-none absolute inset-0 z-0 sales-world-horizon-light" aria-hidden />
          <div className="pointer-events-none absolute inset-0 z-0 sales-world-land-band-light" aria-hidden />
          <div className="pointer-events-none absolute inset-0 z-0 sales-world-soft-glow-light" aria-hidden />
          <div className="pointer-events-none absolute inset-0 z-0 sales-world-vignette-light" aria-hidden />
        </>
      )}

      {/* Header — light or dark theme */}
      <header
        className={`sticky top-0 z-40 shrink-0 border-b transition-colors ${
          darkMode ? 'border-violet-900' : 'border-slate-200/80 bg-white/80 backdrop-blur-md'
        }`}
        style={darkMode ? { backgroundColor: 'hsl(264, 30%, 14%)', backdropFilter: 'none' } : undefined}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[hsl(var(--hatch-primary))]">
              <Zap className="h-4 w-4 text-white" />
            </div>
            <span className={`text-lg font-semibold ${darkMode ? 'text-[hsl(var(--hatch-text-heading-dark))]' : 'text-slate-900'}`}>
              Hatch Onboarding
            </span>
            <span className={`hidden sm:inline text-sm font-medium ${darkMode ? 'text-violet-300' : 'text-[hsl(var(--hatch-primary))]'}`}>
              · Sales World
            </span>
          </div>
          <button
            type="button"
            onClick={toggleDarkMode}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              darkMode
                ? 'text-violet-300 hover:bg-violet-500/20'
                : 'text-slate-600 hover:bg-slate-200/80'
            }`}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Main — scrollable when content is tall */}
      <main className="relative z-20 flex-1 min-h-0 mx-auto w-full max-w-7xl px-3 md:px-4 pt-4 md:pt-6 pb-8 flex flex-col">
        {children}
      </main>

      {/* Sales world decorative layers — bottom buildings/skyline */}
      {darkMode ? (
        <>
          <div className="sales-world-skyline-distant absolute z-0" aria-hidden />
          <div className="sales-world-silhouette absolute z-0" aria-hidden />
          <div className="sales-world-street absolute z-0" aria-hidden />
        </>
      ) : (
        <>
          <div className="sales-world-skyline-distant-light z-0" aria-hidden />
          <div className="sales-world-silhouette-light z-0" aria-hidden />
          <div className="sales-world-street-light z-0" aria-hidden />
        </>
      )}
    </div>
  );
}

export default function HatchLearnLayout({ children }: HatchLearnLayoutProps) {
  return (
    <HatchLearnThemeProvider>
      <HatchLearnLayoutInner>{children}</HatchLearnLayoutInner>
    </HatchLearnThemeProvider>
  );
}
