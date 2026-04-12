'use client';

import type { PipelineGraphicVariant } from './pipelineGraphicTokens';
import { getPipelineBuildingTokens } from './pipelineGraphicTokens';

/**
 * Side-profile fastback sedan (K5-inspired) for course module nodes — richer depth,
 * wheel/tire read, glass, and lighting while keeping pipeline status colors.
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
  const { front, side, roof, win, winLit, glow, platform, shadow } = getPipelineBuildingTokens(variant);
  const live = variant !== 'locked';
  const lit = variant === 'completed';
  const uid = `k5-${variant}-${index}`;

  const w = size * 1.55;
  const h = size * 0.98;

  const tireOuter = 'hsl(220 8% 12%)';
  const tireWall = 'hsl(220 6% 18%)';
  const rimFace = 'hsl(220 10% 38%)';
  const rimInner = 'hsl(220 8% 22%)';
  const rimHighlight = 'hsl(220 15% 55%)';
  const caliper =
    variant === 'active' ? 'hsl(0 72% 48% / 0.85)' : 'hsl(220 10% 28% / 0.5)';

  return (
    <svg width={w} height={h} viewBox="0 0 155 82" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${uid}-bodyShade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.2" />
          <stop offset="35%" stopColor="white" stopOpacity="0.06" />
          <stop offset="70%" stopColor="black" stopOpacity="0.08" />
          <stop offset="100%" stopColor="black" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id={`${uid}-hoodSheen`} x1="0" y1="0" x2="1" y2="0.15">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="35%" stopColor="white" stopOpacity={live ? 0.14 : 0.06} />
          <stop offset="55%" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity={lit ? 0.45 : 0.22} />
          <stop offset="45%" stopColor="white" stopOpacity="0.06" />
          <stop offset="100%" stopColor="black" stopOpacity="0.15" />
        </linearGradient>
        <linearGradient id={`${uid}-tire`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={tireWall} />
          <stop offset="100%" stopColor={tireOuter} />
        </linearGradient>
        <radialGradient id={`${uid}-rim`} cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor={rimHighlight} />
          <stop offset="55%" stopColor={rimFace} />
          <stop offset="100%" stopColor={rimInner} />
        </radialGradient>
        <linearGradient id={`${uid}-rocker`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="black" stopOpacity="0.28" />
          <stop offset="50%" stopColor="black" stopOpacity="0.06" />
          <stop offset="100%" stopColor="black" stopOpacity="0.2" />
        </linearGradient>
        <filter id={`${uid}-softGlow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {live && <ellipse cx="78" cy="76" rx="62" ry="9" fill={glow} opacity={0.85} />}
      <ellipse cx="78" cy="78" rx="48" ry="4.5" fill={shadow} />
      <ellipse cx="78" cy="75" rx="54" ry="7" fill={platform} />

      {/* Wheel wells — depth behind tires */}
      <path
        d="M28 54a15 15 0 0130 0M87 54a15 15 0 0130 0"
        stroke="black"
        strokeOpacity={live ? 0.22 : 0.35}
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />

      {/* Rocker / sill */}
      <path
        d="M10 52h135v7H10v-7z"
        fill={side}
        opacity={0.92}
      />
      <path
        d="M10 52h135v7H10v-7z"
        fill={`url(#${uid}-rocker)`}
        opacity={0.4}
      />

      {/* Main body shell — long hood, fastback, short deck */}
      <path
        d="M11 52
           C9 48 10 42 14 38
           L22 32
           C28 26 38 22 52 20
           L88 18
           C108 17 124 21 134 30
           L140 38
           C143 43 142 48 138 51
           L136 52
           H11Z"
        fill={front}
      />
      <path
        d="M11 52
           C9 48 10 42 14 38
           L22 32
           C28 26 38 22 52 20
           L88 18
           C108 17 124 21 134 30
           L140 38
           C143 43 142 48 138 51
           L136 52
           H11Z"
        fill={`url(#${uid}-bodyShade)`}
      />
      <path
        d="M11 52
           C9 48 10 42 14 38
           L22 32
           C28 26 38 22 52 20
           L88 18
           C108 17 124 21 134 30
           L140 38
           C143 43 142 48 138 51
           L136 52
           H11Z"
        fill={`url(#${uid}-hoodSheen)`}
      />

      {/* Cabin / DLO — darker roof capsule */}
      <path
        d="M36 30
           L54 22
           L96 20
           L122 26
           L132 36
           L134 44
           L35 44
           L35 34
           C35 32 35 31 36 30Z"
        fill={roof}
        opacity={0.94}
      />

      {/* Side glass + quarter */}
      <path
        d="M40 24
           L92 21
           L118 27
           L128 37
           L128 42
           L38 42
           L38 28
           C38 26 39 25 40 24Z"
        fill={win}
        opacity={lit ? 0.5 : 0.32}
      />
      <path
        d="M40 24
           L92 21
           L118 27
           L128 37
           L128 42
           L38 42
           L38 28
           C38 26 39 25 40 24Z"
        fill={`url(#${uid}-glass)`}
        opacity={0.55}
      />

      {variant === 'active' && (
        <path
          d="M48 23 L94 21 L114 26 L124 34 L124 39 L46 39 Z"
          fill={winLit}
          opacity={0.38}
          filter={live ? `url(#${uid}-softGlow)` : undefined}
        />
      )}

      {/* B-pillar */}
      <rect x="78" y="22" width="2.2" height="22" rx="0.5" fill="black" opacity={live ? 0.35 : 0.45} />

      {/* Beltline highlight */}
      <path
        d="M16 40 L132 38"
        stroke="white"
        strokeOpacity={live ? 0.12 : 0.08}
        strokeWidth="0.75"
        strokeLinecap="round"
      />

      {/* Front fascia + tiger-nose grille hint */}
      <path
        d="M11 38 L11 52 L22 52 L24 40 Z"
        fill={side}
        opacity={0.88}
      />
      {live && (
        <>
          <rect x="12" y="41" width="5" height="6" rx="0.5" fill="black" opacity={0.2} />
          <rect x="12.5" y="41.5" width="4" height="5" rx="0.6" fill={winLit} opacity={lit ? 0.95 : 0.55} />
          {/* DRL strip */}
          <rect x="13" y="39" width="5" height="1.2" rx="0.4" fill={winLit} opacity={0.75} />
        </>
      )}

      {/* Rear lamp cluster */}
      {live && (
        <g opacity={lit ? 1 : 0.65}>
          <rect x="133" y="34" width="12" height="17" rx="1.2" fill={side} opacity={0.9} />
          <rect x="136" y="36" width="7" height="3.5" rx="0.5" fill={winLit} opacity={lit ? 0.9 : 0.45} />
          <rect x="136" y="40.5" width="7" height="2.8" rx="0.5" fill={winLit} opacity={lit ? 0.55 : 0.28} />
        </g>
      )}

      {/* Door cut + handle */}
      {live && (
        <>
          <path
            d="M52 44 L52 30"
            stroke="black"
            strokeOpacity="0.06"
            strokeWidth="0.6"
          />
          <rect x="92" y="36" width="5" height="1.4" rx="0.4" fill="black" opacity={0.18} />
        </>
      )}

      {/* Wheels — tire, rim, spokes, caliper peek */}
      {[
        { cx: 43, flip: index % 2 === 1 },
        { cx: 112, flip: index % 2 === 0 },
      ].map(({ cx, flip }) => (
        <g key={cx}>
          <circle cx={cx} cy={54} r={12.5} fill={`url(#${uid}-tire)`} />
          <circle cx={cx} cy={54} r={12.5} fill="black" opacity={0.12} />
          <circle cx={cx} cy={54} r={7.8} fill={`url(#${uid}-rim)`} />
          {live && (
            <circle
              cx={cx + (flip ? 1.2 : -1.2)}
              cy={54 - 0.5}
              r={2.4}
              fill={caliper}
            />
          )}
          {/* 5-spoke hint */}
          {[0, 72, 144, 216, 288].map((deg) => (
            <line
              key={`${cx}-${deg}`}
              x1={cx}
              y1={54}
              x2={cx + Math.cos((deg * Math.PI) / 180) * 5.8}
              y2={54 + Math.sin((deg * Math.PI) / 180) * 5.8}
              stroke={rimInner}
              strokeWidth="1.1"
              strokeLinecap="round"
              opacity={0.85}
            />
          ))}
          <circle cx={cx} cy={54} r={2.2} fill={rimInner} opacity={0.95} />
          <circle cx={cx - 1.5} cy={52.5} r={1.1} fill="white" opacity={live ? 0.2 : 0.1} />
        </g>
      ))}

      {/* Shark fin */}
      {live && <rect x="88" y="17" width="3" height="5" rx="1" fill={roof} opacity={0.85} />}
    </svg>
  );
}
