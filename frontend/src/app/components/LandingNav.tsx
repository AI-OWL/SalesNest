'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SHOW_LANDING_PRICING } from '@/config/landing-flags';
import { cn } from '@/lib/utils';

/** Viewport line (from top) used to decide which section is “current” — below sticky nav. */
const NAV_SCROLL_OFFSET_PX = 112;

function orderedLandingSectionIds(): string[] {
  return [
    'hero',
    'features',
    'teams',
    ...(SHOW_LANDING_PRICING ? ['pricing'] : []),
    'resources',
    'demo',
  ];
}

function computeActiveLandingSectionId(): string {
  const trigger = window.scrollY + NAV_SCROLL_OFFSET_PX;
  let active = 'hero';
  for (const id of orderedLandingSectionIds()) {
    const el = document.getElementById(id);
    if (!el) continue;
    const top = el.getBoundingClientRect().top + window.scrollY;
    if (top <= trigger) active = id;
  }
  return active;
}

type NavLinkConfig = {
  label: string;
  href: string;
  /** In-page highlight on `/` when this returns true for the active section id */
  isActiveForSection?: (sectionId: string) => boolean;
  /** Also highlight this link when the user is on this route (e.g. full `/teams` page) */
  highlightOnPathname?: string;
};

function buildNavLinks(): NavLinkConfig[] {
  return [
    {
      label: 'Product',
      href: '/#features',
      isActiveForSection: (id) => id === 'hero' || id === 'features',
    },
    {
      label: 'For Teams',
      href: '/#teams',
      isActiveForSection: (id) => id === 'teams',
      highlightOnPathname: '/teams',
    },
    ...(SHOW_LANDING_PRICING
      ? [
          {
            label: 'Pricing',
            href: '/#pricing',
            isActiveForSection: (id: string) => id === 'pricing',
          } satisfies NavLinkConfig,
        ]
      : []),
    {
      label: 'Resources',
      href: '/#resources',
      isActiveForSection: (id) => id === 'resources',
    },
    {
      label: 'Request a demo',
      href: '/#demo',
      isActiveForSection: (id) => id === 'demo',
    },
  ];
}

export function LandingNav() {
  const pathname = usePathname();
  const isLanding = pathname === '/';
  const [activeSectionId, setActiveSectionId] = useState('hero');
  const navLinks = useMemo(() => buildNavLinks(), []);

  const updateActiveSection = useCallback(() => {
    if (!isLanding) return;
    setActiveSectionId(computeActiveLandingSectionId());
  }, [isLanding]);

  useEffect(() => {
    if (!isLanding) return;
    updateActiveSection();
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    window.addEventListener('resize', updateActiveSection, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('resize', updateActiveSection);
    };
  }, [isLanding, updateActiveSection]);

  return (
    <nav className="sticky top-0 z-50 bg-background/80 backdrop-blur-md">
      <div className="relative flex items-center justify-between px-8 sm:px-12 py-5">
        {/* Left: Logo */}
        <SalesNestLogo className="h-14 w-auto" />

        {/* Center: Nav links — truly page-centered */}
        <div className="hidden md:flex items-center gap-6 absolute left-1/2 -translate-x-1/2">
          {navLinks.map((link) => {
            const highlighted =
              (isLanding && link.isActiveForSection?.(activeSectionId) === true) ||
              (link.highlightOnPathname != null && pathname === link.highlightOnPathname);
            return (
              <Link
                key={link.href + link.label}
                href={link.href}
                className={cn(
                  'text-[14px] transition-colors whitespace-nowrap',
                  highlighted
                    ? 'text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Right: theme + Log in + CTA */}
        <div className="flex items-center gap-2 sm:gap-4">
          <ThemeToggle className="shrink-0" />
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
