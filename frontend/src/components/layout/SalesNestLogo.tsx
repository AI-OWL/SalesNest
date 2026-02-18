'use client';

interface SalesNestLogoProps {
  className?: string;
}

export function SalesNestLogo({ className }: SalesNestLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 520 130"
      className={className}
      aria-label="SalesNest"
    >
      {/* Icon — egg */}
      <ellipse
        cx="52" cy="58" rx="38" ry="48"
        fill="hsl(var(--primary) / 0.12)"
        stroke="hsl(var(--primary) / 0.25)"
        strokeWidth="1.5"
      />
      {/* Icon — arrow chart */}
      <path
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M30,72 L42,52 L54,62 L74,32"
      />
      <path
        fill="hsl(var(--primary))"
        d="M68,28 L78,30 L74,40Z"
      />
      {/* Icon — nest lines */}
      <path
        fill="none"
        stroke="hsl(var(--muted-foreground) / 0.5)"
        strokeWidth="2"
        strokeLinecap="round"
        d="M22,88 Q52,102 82,88"
      />
      <path
        fill="none"
        stroke="hsl(var(--muted-foreground) / 0.4)"
        strokeWidth="1.5"
        strokeLinecap="round"
        d="M28,94 Q52,106 76,94"
      />
      {/* Wordmark */}
      <text
        y="82"
        fontSize="58"
        letterSpacing="-0.03em"
        fontFamily="Inter, system-ui, sans-serif"
      >
        <tspan x="110" fontWeight="800" fill="hsl(var(--primary))">Sales</tspan>
        <tspan fontWeight="500" fill="hsl(var(--foreground))">Nest</tspan>
      </text>
    </svg>
  );
}
