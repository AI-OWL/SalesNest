'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { BRAND_ASSETS, BRAND_LOGO_SIZES } from '@/lib/branding/brandAssets';

export type SalesNestLogoVariant = 'full' | 'mark' | 'wordmark';

interface SalesNestLogoProps {
  className?: string;
  /** `mark` = icon only. `full` = icon + SalesNest wordmark. `wordmark` = lowercase name only. */
  variant?: SalesNestLogoVariant;
  /** Set on above-the-fold logos (auth shell, nav). */
  priority?: boolean;
}

export function SalesNestLogo({ className, variant = 'full', priority = false }: SalesNestLogoProps) {
  const { width, height } = BRAND_LOGO_SIZES.mark;

  if (variant === 'mark') {
    return (
      <Image
        src={BRAND_ASSETS.logoMark}
        alt="SalesNest"
        width={width}
        height={height}
        priority={priority}
        className={cn('h-auto w-auto object-contain object-left', className)}
      />
    );
  }

  if (variant === 'wordmark') {
    return (
      <span
        className={cn(
          'inline-block max-w-full truncate text-lg font-semibold leading-none tracking-[-0.02em] text-[color:var(--t1)]',
          className,
        )}
      >
        salesnest
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-2.5 text-lg leading-none',
        className,
      )}
    >
      <Image
        src={BRAND_ASSETS.logoMark}
        alt=""
        aria-hidden
        width={width}
        height={height}
        priority={priority}
        className="h-[1.22em] w-auto shrink-0 object-contain object-left"
      />
      <span className="min-w-0 truncate font-semibold tracking-[-0.02em] whitespace-nowrap">
        <span className="text-foreground">Sales</span>
        <span className="text-[color:var(--blue,hsl(var(--primary)))]">Nest</span>
      </span>
    </span>
  );
}
