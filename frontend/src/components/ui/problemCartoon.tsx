'use client'

import { cn } from '@/lib/utils'

/** Tiny flat vignettes for the landing problem spotlight — hue via `currentColor`. */
export type ProblemScene =
  | 'diverge'
  | 'late'
  | 'live'
  | 'ramp'
  | 'dust'
  | 'guess'
  | 'scale'
  | 'scorecard'
  | 'unread'
  | 'forecast'
  | 'quiet'
  | 'exit'
  | 'churn'
  | 'leak'
  | 'cost'
  | 'delayed'

type Props = {
  scene: ProblemScene
  className?: string
  /** Soft wash behind the doodle (from Features HUE.wash). */
  washClassName?: string
  inkClassName?: string
}

/**
 * Simple title-matched cartoons for problem cards.
 * Drawn as flat SVG so they stay sharp, cheap, and colorable per hue.
 */
export function ProblemCartoon({ scene, className, washClassName, inkClassName }: Props) {
  return (
    <div
      className={cn(
        'relative flex aspect-[5/3] w-full max-w-[11.5rem] items-center justify-center overflow-hidden rounded-[16px]',
        washClassName,
        className,
      )}
      aria-hidden
    >
      <svg
        viewBox="0 0 160 96"
        className={cn('h-[88%] w-[88%]', inkClassName)}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <SceneArt scene={scene} />
      </svg>
    </div>
  )
}

function SceneArt({ scene }: { scene: ProblemScene }) {
  switch (scene) {
    case 'diverge':
      return (
        <>
          <circle cx="40" cy="58" r="10" className="fill-current opacity-90" />
          <circle cx="80" cy="40" r="10" className="fill-current opacity-75" />
          <circle cx="120" cy="58" r="10" className="fill-current opacity-60" />
          <path
            d="M80 22v8M80 48c-14 10-28 16-40 18M80 48c14 10 28 16 40 18"
            className="stroke-current"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path d="M28 28h24M108 28h24" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
        </>
      )
    case 'late':
      return (
        <>
          <circle cx="78" cy="50" r="28" className="stroke-current" strokeWidth="4" opacity="0.9" />
          <path d="M78 32v20l12 8" className="stroke-current" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="118" cy="30" r="10" className="fill-current opacity-80" />
          <path d="M118 26v8M114 30h8" className="stroke-white" strokeWidth="2" strokeLinecap="round" />
        </>
      )
    case 'live':
      return (
        <>
          <rect x="28" y="28" width="70" height="48" rx="10" className="stroke-current" strokeWidth="3.5" opacity="0.9" />
          <circle cx="63" cy="48" r="8" className="fill-current opacity-80" />
          <path d="M48 66c6-8 24-8 30 0" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <path
            d="M112 34l18 14-18 14V34z"
            className="fill-current opacity-85"
          />
          <path d="M138 40v16" className="stroke-current" strokeWidth="3.5" strokeLinecap="round" opacity="0.5" />
        </>
      )
    case 'ramp':
      return (
        <>
          <path d="M36 72h88" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          <path d="M40 68L72 40l24 14 28-30" className="stroke-current" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="124" cy="24" r="7" className="fill-current" />
          <path d="M54 28v20h14" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        </>
      )
    case 'dust':
      return (
        <>
          <rect x="42" y="22" width="52" height="58" rx="6" className="stroke-current" strokeWidth="3.5" />
          <path d="M52 38h32M52 50h24M52 62h28" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
          <path d="M108 34l18 18M126 34L108 52" className="stroke-current" strokeWidth="4" strokeLinecap="round" />
          <circle cx="34" cy="70" r="3" className="fill-current opacity-35" />
          <circle cx="128" cy="68" r="2.5" className="fill-current opacity-30" />
        </>
      )
    case 'guess':
      return (
        <>
          <circle cx="80" cy="44" r="22" className="stroke-current" strokeWidth="4" />
          <path
            d="M70 40c2-8 20-10 22 0 0 8-11 8-11 16"
            className="stroke-current"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="81" cy="66" r="3" className="fill-current" />
          <path d="M118 28c6-2 12 4 8 10M36 30c-5 2-6 10-1 12" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
        </>
      )
    case 'scale':
      return (
        <>
          <circle cx="40" cy="56" r="9" className="fill-current" />
          <circle cx="68" cy="62" r="7" className="fill-current opacity-75" />
          <circle cx="92" cy="64" r="6" className="fill-current opacity-55" />
          <circle cx="114" cy="66" r="5" className="fill-current opacity-40" />
          <path d="M40 36v12M28 42h24" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <path d="M120 28c10 4 14 16 6 24" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
        </>
      )
    case 'scorecard':
      return (
        <>
          <rect x="36" y="22" width="88" height="56" rx="8" className="stroke-current" strokeWidth="3.5" />
          <path d="M52 40h24M52 52h40M52 64h16" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
          <path d="M100 36l8 8 14-16" className="stroke-current" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.25" />
          <circle cx="116" cy="58" r="8" className="stroke-current" strokeWidth="3" />
          <path d="M116 54v8M112 58h8" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )
    case 'unread':
      return (
        <>
          <rect x="44" y="24" width="48" height="56" rx="6" className="fill-current opacity-15" />
          <rect x="52" y="18" width="48" height="56" rx="6" className="stroke-current" strokeWidth="3.5" />
          <path d="M62 34h28M62 46h20" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
          <circle cx="118" cy="30" r="9" className="fill-current" />
          <path d="M118 26v5M118 35.5v1" className="stroke-white" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )
    case 'forecast':
      return (
        <>
          <path d="M28 68h104" className="stroke-current" strokeWidth="2.5" opacity="0.3" />
          <path
            d="M36 58l22-10 18 14 28-28 18 8"
            className="stroke-current"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.35"
          />
          <path d="M36 58l22-10 18 14 20-8" className="stroke-current" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M112 28l16 0M120 20v16" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
        </>
      )
    case 'quiet':
      return (
        <>
          <circle cx="70" cy="44" r="16" className="stroke-current" strokeWidth="3.5" opacity="0.85" />
          <path d="M58 70c6-10 18-10 24 0" className="stroke-current" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M98 36c8 2 12 10 10 18M108 30c12 4 16 16 12 26" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          <path d="M98 36l-4 6M108 30l-4 7" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
        </>
      )
    case 'exit':
      return (
        <>
          <rect x="34" y="22" width="48" height="58" rx="6" className="stroke-current" strokeWidth="3.5" />
          <circle cx="70" cy="52" r="3" className="fill-current" />
          <path d="M96 48h28M112 36l16 12-16 12" className="stroke-current" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="52" cy="36" r="6" className="fill-current opacity-50" />
        </>
      )
    case 'churn':
      return (
        <>
          <path
            d="M48 60c0-18 14-30 32-30s32 12 32 30"
            className="stroke-current"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.85"
          />
          <path d="M48 60h64" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.35" />
          <path d="M96 30l10-10M106 30l-10-10" className="stroke-current" strokeWidth="3" strokeLinecap="round" />
          <circle cx="64" cy="48" r="5" className="fill-current opacity-60" />
        </>
      )
    case 'leak':
      return (
        <>
          <path d="M40 28h56l-8 40H48L40 28z" className="stroke-current" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M72 68v14" className="stroke-current" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="72" cy="86" r="3" className="fill-current opacity-70" />
          <path d="M112 36c10 0 16 10 10 18s-18 6-18-2 6-16 8-16" className="stroke-current" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        </>
      )
    case 'cost':
      return (
        <>
          <circle cx="58" cy="48" r="22" className="stroke-current" strokeWidth="3.5" />
          <path d="M58 36v24M50 42h16M50 54h16" className="stroke-current" strokeWidth="3" strokeLinecap="round" />
          <path d="M96 40h36M114 28v40" className="stroke-current" strokeWidth="3.5" strokeLinecap="round" opacity="0.55" />
        </>
      )
    case 'delayed':
      return (
        <>
          <rect x="30" y="30" width="58" height="42" rx="8" className="stroke-current" strokeWidth="3.5" opacity="0.45" />
          <rect x="58" y="22" width="58" height="42" rx="8" className="stroke-current" strokeWidth="3.5" />
          <path d="M70 40h34M70 52h22" className="stroke-current" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
          <circle cx="128" cy="70" r="10" className="fill-current opacity-80" />
          <path d="M128 65v7l4 3" className="stroke-white" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )
    default:
      return <circle cx="80" cy="48" r="18" className="stroke-current" strokeWidth="3.5" />
  }
}
