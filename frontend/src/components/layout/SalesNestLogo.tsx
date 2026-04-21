'use client';

import { useId } from 'react';

export type SalesNestLogoVariant = 'full' | 'mark';

interface SalesNestLogoProps {
  className?: string;
  /** `mark` = icon only (collapsed rail). `full` = icon + SalesNest wordmark. */
  variant?: SalesNestLogoVariant;
}

/**
 * Brand lockup aligned with SalesNest marketing: white woven nest, coral growth arrow
 * on a soft warm glow; wordmark “Sales” (foreground) + “Nest” (primary accent).
 */
export function SalesNestLogo({ className, variant = 'full' }: SalesNestLogoProps) {
  const uid = useId().replace(/:/g, '');
  const glowId = `sn-nest-glow-${uid}`;

  const mark = (
    <>
      <defs>
        <radialGradient id={glowId} cx="48%" cy="42%" r="58%">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.42" />
          <stop offset="55%" stopColor="hsl(var(--primary))" stopOpacity="0.14" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Warm glow behind arrow (dark coral wash) */}
      <ellipse cx="52" cy="56" rx="36" ry="44" fill={`url(#${glowId})`} />
      {/* Nest — thick woven curves in white / foreground */}
      <g transform="translate(-28, 14) scale(0.72)">
        <path
          fill="hsl(var(--foreground))"
          d="M56.52,101.64c8.91,9.04,25.55,9.83,37.17,13.88,7.92,2.76,15.1,7.7,22.86,10.56,13.83,5.09,29.76,4.21,37.78-9.62l-22.81,5.41-3.75-5.86c14.2-5.31,32.26-4.5,41.66-18.32-6.3,40.33-52,60.82-87.46,40.99-13.69-7.66-26.32-23.24-28.72-39.04-.08-.53-.57-2.4.33-2.4.3,1.48,1.85,3.33,2.91,4.42ZM127.78,136.15c-13.59-.75-24.4-9.68-36.72-13.87-7.41-2.52-15.31-3.56-22.79-5.82,4.14,6.57,10,10.9,17.74,12.24,3.84.66,8.12-.39,10.85.14.49.09,8.45,3.97,8.94,4.33.21.16.6.5.46.67l-11.44,2.75c9.42,2.67,19.56,3.3,29.13.98l3.83-1.43Z"
        />
        <path
          fill="hsl(var(--foreground))"
          d="M72.78,77.47c-10.36,3.53-20.93,9.16-5.14,16.02,20.55,8.93,45.93,7.19,60.06,29.22.5.78,1.18,1.38.99,2.44-.37.37-8.98-1.92-10.1-2.49-1.84-.94-2.98-2.9-4.59-4.11-7.4-5.56-16.14-9.15-25.04-11.58-9.35-2.56-35.28-6.54-36.74-18.66-1.42-11.79,13.22-15.84,21.76-19.01l-1.21,8.17Z"
        />
        <path
          fill="hsl(var(--foreground))"
          d="M148.85,69.75c21.32,4.28,32.68,21.43,6.52,31.48-10.68,4.1-22.54,4.82-33.05,9.54l-6.9-4.39c.98-1.04,2.94-1.79,4.27-2.36,12.05-5.2,27.08-5.64,38.16-11.75,12.94-7.14-1.63-12.9-9.01-15.19v-7.33Z"
        />
      </g>
      {/* Growth arrow — coral / primary */}
      <path
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M30,72 L42,52 L54,62 L74,32"
      />
      <path fill="hsl(var(--primary))" d="M68,28 L78,30 L74,40Z" />
    </>
  );

  if (variant === 'mark') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 104 130"
        className={className}
        aria-label="SalesNest"
      >
        {mark}
      </svg>
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 130" className={className} aria-label="SalesNest">
      {mark}
      <text
        y="82"
        fontSize="58"
        letterSpacing="-0.04em"
        fontFamily="Inter, system-ui, sans-serif"
      >
        <tspan x="110" fontWeight="800" fill="hsl(var(--foreground))">
          Sales
        </tspan>
        <tspan fontWeight="700" fill="hsl(var(--primary))">
          Nest
        </tspan>
      </text>
    </svg>
  );
}
