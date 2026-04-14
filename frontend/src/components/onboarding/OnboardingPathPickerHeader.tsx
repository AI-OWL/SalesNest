'use client';

import Link from 'next/link';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { onboardingShellRowClass } from '@/app/onboarding/onboardingShellClasses';
import { cn } from '@/lib/utils';

/**
 * Product-led top bar for the onboarding path picker — logo → home, sign-in, theme.
 */
export function OnboardingPathPickerHeader() {
  return (
    <header
      className={cn(
        'sticky top-0 z-[60] border-b border-border/50',
        'bg-background/75 backdrop-blur-xl supports-[backdrop-filter]:bg-background/65',
        'shadow-[0_1px_0_hsl(var(--border)/0.4)]'
      )}
    >
      <div
        className={cn(
          'flex h-16 items-center justify-between gap-3 sm:gap-6',
          onboardingShellRowClass({ reserveRail: false })
        )}
      >
        <div className="flex min-w-0 flex-1 items-center">
          <Link
            href="/"
            className={cn(
              'flex min-w-0 items-center rounded-lg outline-none ring-offset-2 ring-offset-background',
              'transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary/40'
            )}
            aria-label="SalesNest — Home"
          >
            <SalesNestLogo className="h-9 w-auto max-w-[200px] sm:h-10 sm:max-w-[240px] md:h-11 md:max-w-[280px]" />
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <span className="hidden rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground md:inline-block">
            Get started
          </span>
          <ThemeToggle />
          <Button variant="outline" size="sm" className="rounded-full border-border/80 text-sm" asChild>
            <Link href="/auth/login">Sign in</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
