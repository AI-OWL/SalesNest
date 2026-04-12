'use client';

import type { PipelineGraphicVariant } from './pipelineGraphicTokens';
import { getPipelineBuildingTokens } from './pipelineGraphicTokens';

/**
 * Stylized fastback sedan silhouette (Kia K5–inspired) for course module nodes.
 * Uses the same pipeline CSS variables as buildings so status colors stay consistent.
 */
export function KiaK5ModuleIcon({
  variant,
  size = 100,
  index = 0,
}: {
  variant: PipelineGraphicVariant;
  size?: number;
  index?: number;
}) {
  const { front, side, roof, win, winLit, glow, platform, shadow, door } = getPipelineBuildingTokens(variant);
  const live = variant !== 'locked';
  const lit = variant === 'completed';
  const uid = `k5-${variant}-${index}`;

  const w = size * 1.42;
  const h = size * 0.95;

  return (
    <svg width={w} height={h} viewBox="0 0 142 78" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.12" />
          <stop offset="55%" stopColor="white" stopOpacity="0" />
          <stop offset="100%" stopColor="black" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={`${uid}-skirt`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="black" stopOpacity="0.2" />
          <stop offset="100%" stopColor="black" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {live && <ellipse cx="71" cy="72" rx="58" ry="10" fill={glow} />}
      <ellipse cx="71" cy="75" rx="44" ry="5" fill={shadow} />
      <ellipse cx="71" cy="72" rx="50" ry="8" fill={platform} />

      {/* Lower rocker — darker side tone */}
      <rect x="10" y="46" width="122" height="10" rx="2" fill={side} opacity={0.88} />
      <rect x="10" y="46" width="122" height="10" rx="2" fill={`url(#${uid}-skirt)`} opacity={0.28} />

      {/* Main hull — K5-style long hood, swept roof, short rear deck */}
      <path
        d="M12 46
           C12 40 14 36 20 34
           L32 28
           C40 23 52 20 64 19
           L96 18
           C112 18 124 22 130 30
           L134 38
           C136 42 134 46 130 48
           L14 48
           C12 48 12 47 12 46Z"
        fill={front}
      />
      <path
        d="M12 46
           C12 40 14 36 20 34
           L32 28
           C40 23 52 20 64 19
           L96 18
           C112 18 124 22 130 30
           L134 38
           C136 42 134 46 130 48
           L14 48
           C12 48 12 47 12 46Z"
        fill={`url(#${uid}-body)`}
      />

      {/* Cabin / glasshouse — fastback sweep */}
      <path
        d="M38 28
           L58 20
           L92 19
           L118 26
           L126 34
           L128 40
           L36 40
           L36 32
           C36 30 37 29 38 28Z"
        fill={roof}
        opacity={0.92}
      />
      <path
        d="M42 22
           L88 20
           L116 27
           L124 36
           L124 39
           L40 39
           L40 26
           C40 24 41 23 42 22Z"
        fill={win}
        opacity={lit ? 0.55 : 0.35}
      />
      {variant === 'active' && (
        <path
          d="M48 24 L78 22 L108 28 L112 34 L46 34 Z"
          fill={winLit}
          opacity={0.35}
        />
      )}

      {/* Character line */}
      <path
        d="M18 40 L124 38"
        stroke="black"
        strokeOpacity={0.08}
        strokeWidth={0.8}
      />

      {/* Front fascia */}
      <path d="M12 40 L12 46 L20 46 L22 40 Z" fill={side} opacity={0.85} />
      {live && (
        <rect x="13" y="41" width="4" height="3" rx="0.8" fill={winLit} opacity={lit ? 0.9 : 0.5} />
      )}

      {/* Rear lamp */}
      {live && (
        <rect x="128" y="38" width="3" height="5" rx="0.6" fill={winLit} opacity={lit ? 0.85 : 0.35} />
      )}

      {/* Wheels */}
      <circle cx="40" cy="50" r="9" fill="#1a1d24" opacity={0.92} />
      <circle cx="40" cy="50" r="5" fill="#2a3038" opacity={0.9} />
      <circle cx="104" cy="50" r="9" fill="#1a1d24" opacity={0.92} />
      <circle cx="104" cy="50" r="5" fill="#2a3038" opacity={0.9} />
      {index % 2 === 1 && live && (
        <>
          <circle cx="40" cy="50" r="2" fill={winLit} opacity={0.25} />
          <circle cx="104" cy="50" r="2" fill={winLit} opacity={0.25} />
        </>
      )}

      {/* Grille hint */}
      <rect x="10" y="42" width="3" height="5" rx="0.5" fill={door} opacity={0.5} />
    </svg>
  );
}
