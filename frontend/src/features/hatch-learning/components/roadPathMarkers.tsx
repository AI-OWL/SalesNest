/** Finish marker on module path roads (flag icon — distinct from START “S”). */
export function RoadPathEndMarker({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <circle
        cx={cx}
        cy={cy}
        r="28"
        fill="none"
        stroke="color-mix(in oklab, var(--blue) 45%, transparent)"
        strokeWidth="8"
        opacity="0.3"
      />
      <circle
        cx={cx}
        cy={cy}
        r="20"
        fill="color-mix(in oklab, var(--blue-h) 18%, var(--s2))"
        stroke="color-mix(in oklab, var(--blue-h) 65%, transparent)"
        strokeWidth="2"
      />
      <g transform={`translate(${cx}, ${cy})`} aria-hidden>
        <line
          x1="0"
          y1="-10"
          x2="0"
          y2="10"
          stroke="color-mix(in oklab, var(--blue-h) 85%, var(--t2))"
          strokeWidth="2.25"
          strokeLinecap="round"
        />
        <path
          d="M0 -8 L11 -4.5 L0 -1 Z"
          fill="color-mix(in oklab, var(--blue) 92%, white)"
          stroke="color-mix(in oklab, var(--blue-h) 70%, transparent)"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </g>
    </>
  );
}
