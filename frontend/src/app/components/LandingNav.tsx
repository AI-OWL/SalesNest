'use client';

import Link from 'next/link';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { Button } from '@/components/ui/button';

const navLinks = [
  { label: 'Products', href: '#features' },
  { label: 'Team', href: '#team' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Resources', href: '#resources' },
  { label: 'About', href: '#about' },
  { label: 'Request a demo', href: '#demo' },
];

export function LandingNav() {
  return (
    <nav className="sticky top-0 z-50 bg-background/80 backdrop-blur-md">
      <div className="relative flex items-center justify-between px-8 sm:px-12 py-5">
        {/* Left: Logo */}
        <a href="#about" aria-label="Go to About SalesNest section">
          <SalesNestLogo className="h-14 w-auto" />
        </a>

        {/* Center: Nav links — truly page-centered */}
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

        {/* Right: Log in + CTA */}
        <div className="flex items-center gap-4">
          <Link
            href="/auth/login"
            className="hidden sm:block text-[14px] text-muted-foreground hover:text-foreground transition-colors"
          >
            Log in
          </Link>
          <Button
            size="default"
            className="rounded-lg text-[14px] bg-surface-alt text-foreground shadow-card-3d translate-y-0 hover:brightness-110 active:shadow-card-3d-active active:translate-y-[3px] transition-all duration-100"
            asChild
          >
            <Link href="/onboarding">
              Get SalesNest free
            </Link>
          </Button>
        </div>
      </div>
    </nav>
  );
}
