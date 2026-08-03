import { cn } from '@/lib/utils';

/**
 * Shared horizontal shell for unified onboarding (individual / team long-scroll):
 * header, sticky progress, and main column share the same max width and rail reserve
 * so edges line up with the fixed Live Coach panel on large screens.
 */
export const ONBOARDING_SHELL_MAX_W = 'max-w-[1600px]';
export const ONBOARDING_SHELL_PAD_X = 'px-4 sm:px-6 md:px-8';
/** Reserves space for the fixed right coach rail , keep in sync with onboarding flows. */
export const ONBOARDING_SHELL_RAIL_RESERVE = 'lg:pr-[min(400px,33vw)] xl:pr-[420px]';

export function onboardingShellRowClass(options?: { reserveRail?: boolean }) {
  const reserve = options?.reserveRail !== false;
  return cn(
    'mx-auto w-full',
    ONBOARDING_SHELL_MAX_W,
    ONBOARDING_SHELL_PAD_X,
    reserve ? ONBOARDING_SHELL_RAIL_RESERVE : null
  );
}

/** Horizontal padding inside the fixed Live Coach rail (scroll area). Slightly roomier than the main shell. */
export const ONBOARDING_COACH_RAIL_INNER_PAD_X = 'px-6 sm:px-7 md:px-8 xl:px-10';
