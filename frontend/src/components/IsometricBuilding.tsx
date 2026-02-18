/* ─────────────────────────────────────────────
   ISOMETRIC BUILDING — colors from globals.css (--pipeline-building-*)
   ───────────────────────────────────────────── */
export function IsometricBuilding({
  variant,
  size = 100,
}: {
  variant: 'completed' | 'active' | 'locked';
  size?: number;
}) {
  const isActive = variant === 'active';
  const isCompleted = variant === 'completed';
  const pre = '--pipeline-building-' + variant;

  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" fill="none" aria-hidden>
      {(isActive || isCompleted) && (
        <ellipse cx="48" cy="110" rx="48" ry="14" fill={`hsl(var(${pre}-glow) / 0.2)`} />
      )}
      <ellipse cx="48" cy="113" rx="36" ry="5" fill="hsl(var(--pipeline-road-shadow) / 0.15)" />
      <ellipse cx="48" cy="110" rx="40" ry="8" fill={`hsl(var(${pre}-platform) / 0.25)`} />
      <rect x="10" y="22" width="56" height="84" rx="3" fill={`hsl(var(${pre}-front))`} />
      <rect x="10" y="22" width="4" height="84" rx="1" fill="hsl(var(--pipeline-building-win) / 0.06)" />
      <path d="M66 22 L84 12 L84 98 L66 106 Z" fill={`hsl(var(${pre}-side))`} />
      <path d="M8 22 L28 10 L84 10 L66 22 Z" fill={`hsl(var(${pre}-roof))`} />
      <path d="M8 22 L28 10 L56 10 L38 22 Z" fill={`hsl(var(${pre}-roof))`} opacity="0.2" />
      {[30, 44, 58, 72, 86].map((y) => (
        <g key={y}>
          <rect x="16" y={y} width="12" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-opacity))`} />
          <rect x="34" y={y} width="12" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-opacity))`} />
          <rect x="52" y={y} width="9" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-opacity))`} />
        </g>
      ))}
      {(isActive || isCompleted) && (
        <>
          <rect x="16" y="44" width="12" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-lit-opacity))`} />
          <rect x="34" y="72" width="12" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-lit-opacity))`} />
          <rect x="52" y="30" width="9" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-lit-opacity))`} />
          <rect x="16" y="86" width="12" height="9" rx="1.5" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-lit-opacity))`} />
        </>
      )}
      {[30, 44, 58, 72].map((y) => (
        <rect key={`s${y}`} x="70" y={y - 4} width="8" height="8" rx="1" fill={`hsl(var(--pipeline-building-win) / var(--pipeline-building-win-opacity))`} opacity="0.4" />
      ))}
      <rect x="32" y="92" width="14" height="14" rx="2" fill={`hsl(var(${pre}-side))`} />
      <rect x="32" y="92" width="14" height="14" rx="2" fill="hsl(var(--pipeline-building-door-overlay) / var(--pipeline-building-door-overlay-opacity))" />
      <circle cx="43" cy="100" r="1.5" fill="hsl(var(--pipeline-building-win) / 0.3)" />
      <rect x="44" y="3" width="2" height="9" rx="1" fill={`hsl(var(${pre}-roof))`} />
      <circle cx="45" cy="2" r="2.5" fill={`hsl(var(${pre}-roof))`} />
    </svg>
  );
}
