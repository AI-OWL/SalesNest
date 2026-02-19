'use client';

import { Zap, Moon, Sun } from 'lucide-react';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { darkMode, toggleDarkMode, hideNav } = useHatchLearnTheme();

  return (
    <div
      className={`relative min-h-screen min-w-0 font-jakarta flex flex-col transition-colors overflow-hidden ${
        darkMode ? 'bg-background' : 'hatch-learn-light-mode bg-hatch-learn-light'
      }`}
    >
      {/* Dark mode: floating particles */}
      {darkMode && !hideNav && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden>
          {[...Array(40)].map((_, i) => (
            <div
              key={i}
              className="absolute w-1 h-1 bg-primary/30 rounded-full animate-float"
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
      {/* Header — hidden when in full-screen block view (e.g. ModuleRoom block page) */}
      {!hideNav && (
        <header
          className={`sticky top-0 z-40 shrink-0 border-b border-border transition-colors ${
            darkMode ? 'bg-card/95 backdrop-blur-sm' : 'bg-card/80 backdrop-blur-md'
          }`}
        >
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                <Zap className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="text-lg font-semibold text-foreground">
                Hatch Onboarding
              </span>
              <span className="hidden sm:inline text-sm font-medium text-primary">
                · Sales World
              </span>
            </div>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-foreground hover:bg-muted transition-colors"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </header>
      )}

      {/* Main — full width when hideNav (block view), otherwise max-w-7xl */}
      <main className={`relative z-20 flex-1 min-h-0 min-w-0 w-full flex flex-col ${hideNav ? 'mx-0 max-w-none px-0 overflow-x-hidden' : 'mx-auto max-w-7xl px-3 md:px-4 pt-4 md:pt-6 pb-8'}`}>
        {children}
      </main>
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
