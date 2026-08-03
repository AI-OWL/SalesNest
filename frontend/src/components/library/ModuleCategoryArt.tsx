'use client'

import type { ModuleCategory } from '@/types/module'

type VisualTone = 'neutral' | 'elevated'

function artColors(tone: VisualTone) {
  if (tone === 'elevated') {
    return {
      stroke: 'var(--t3)',
      fillBar: 'var(--line2)',
      fillBarAlt: 'var(--s4)',
    }
  }
  return { stroke: 'var(--s4)', fillBar: 'var(--s4)', fillBarAlt: 'var(--s4)' }
}

/** Category geometry , `neutral` for dense UI; `elevated` for library cards (softer accent strokes). */
export function ModuleCategoryArt({
  category,
  visualTone = 'neutral',
}: {
  category: ModuleCategory
  visualTone?: VisualTone
}) {
  const { stroke, fillBar, fillBarAlt } = artColors(visualTone)
  const bar = (i: number) => (visualTone === 'elevated' && i % 2 === 1 ? fillBarAlt : fillBar)

  switch (category) {
    case 'cold_call':
      return (
        <div className="flex items-end justify-center gap-1" aria-hidden>
          {[16, 24, 20, 28, 22].map((h, i) => (
            <div key={i} className="w-1.5 rounded-[2px]" style={{ height: `${h}px`, background: bar(i) }} />
          ))}
        </div>
      )
    case 'enterprise':
      return (
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="20" cy="20" r="14" stroke={stroke} strokeWidth="1.5" />
          <circle cx="20" cy="20" r="8" stroke={stroke} strokeWidth="1.5" />
          <circle cx="20" cy="20" r="3" stroke={stroke} strokeWidth="1.5" />
        </svg>
      )
    case 'objections':
      return (
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M20 4l10 4v8c0 5-10 10-10 10S10 21 10 16V8z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      )
    case 'closing':
      return (
        <div className="flex flex-col items-center justify-center gap-[5px]" aria-hidden>
          {[44, 36, 44, 28].map((w, i) => (
            <div key={i} className="h-[3px] rounded-[2px]" style={{ width: `${w}px`, background: bar(i) }} />
          ))}
        </div>
      )
    case 'new_hire':
      return (
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
          <circle cx="16" cy="10" r="5" stroke={stroke} strokeWidth="1.5" />
          <path d="M6 26c0-5.5 4.5-10 10-10" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M24 18v8M20 22h8" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )
    case 'coaching':
      return (
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden>
          <path
            d="M4 24l6-8 5 5 5-10 6 6"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    case 'custom':
    default:
      return (
        <div className="grid grid-cols-2 gap-1 place-items-center" style={{ width: 28, height: 28 }} aria-hidden>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="size-2 rounded-[2px]" style={{ background: bar(i) }} />
          ))}
        </div>
      )
  }
}
