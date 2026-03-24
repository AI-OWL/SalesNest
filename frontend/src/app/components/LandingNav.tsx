'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const navLinks = [
  { label: 'Products', href: '#features' },
  { label: 'Team', href: '#team' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Resources', href: '#resources' },
  { label: 'About', href: '#about' },
  { label: 'Request a demo', href: '#demo' },
];

export function LandingNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  return (
    <nav className="sticky top-0 z-50">
      <div className="relative z-[100] flex items-center justify-between gap-4 border-b border-border/60 bg-background/85 px-4 py-4 backdrop-blur-md sm:px-8 lg:px-12 sm:py-5">
        <a href="#about" aria-label="Go to About SalesNest section" className="shrink-0">
          <SalesNestLogo className="h-11 sm:h-14 w-auto" />
        </a>

        <div className="hidden md:flex items-center gap-6 absolute left-1/2 -translate-x-1/2">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[14px] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
            >
              {link.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <Link
            href="/auth/login"
            className="hidden sm:block text-[14px] text-muted-foreground hover:text-foreground transition-colors"
          >
            Log in
          </Link>
          <Button
            size="default"
            className="hidden sm:inline-flex rounded-lg text-[14px] bg-surface-alt text-foreground shadow-card-3d translate-y-0 hover:brightness-110 active:shadow-card-3d-active active:translate-y-[3px] transition-all duration-100"
            asChild
          >
            <Link href="/onboarding">Get SalesNest free</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="md:hidden h-10 w-10 rounded-lg border-border"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'md:hidden fixed inset-0 z-[80] bg-background/95 backdrop-blur-md transition-opacity duration-200',
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
        aria-hidden={!mobileOpen}
      >
        <div className="flex h-full flex-col pt-20 px-6 pb-8">
          <ul className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="block rounded-xl px-4 py-3.5 text-base font-medium text-foreground hover:bg-muted/80 transition-colors"
                  onClick={() => setMobileOpen(false)}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-col gap-3 pt-8 border-t border-border">
            <Link
              href="/auth/login"
              className="rounded-xl px-4 py-3 text-center text-base font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
              onClick={() => setMobileOpen(false)}
            >
              Log in
            </Link>
            <Button size="lg" className="w-full rounded-xl shadow-btn-3d" asChild>
              <Link href="/onboarding" onClick={() => setMobileOpen(false)}>
                Get SalesNest free
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </nav>
  );
}
