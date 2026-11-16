/**
 * Typewriter fill for course wizard composers.
 * Respects prefers-reduced-motion (instant set). Supports abort via AbortSignal.
 */

export type TypeTextOptions = {
  /** Characters per tick when animating. */
  charsPerTick?: number
  /** Delay between ticks in ms. */
  tickMs?: number
  signal?: AbortSignal
  /** Force instant fill (also used when prefers-reduced-motion). */
  reduceMotion?: boolean
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Animate `text` into `setValue`. Resolves when complete or aborted.
 * On abort, leaves the last written prefix (caller may reset if needed).
 */
export async function typeTextIntoField(
  setValue: (next: string) => void,
  text: string,
  opts: TypeTextOptions = {},
): Promise<void> {
  const full = text ?? ''
  const reduce = opts.reduceMotion === true || prefersReducedMotion()
  if (reduce || !full) {
    if (opts.signal?.aborted) return
    setValue(full)
    return
  }

  const charsPerTick = Math.max(1, opts.charsPerTick ?? 3)
  const tickMs = Math.max(8, opts.tickMs ?? 16)
  let i = 0
  setValue('')

  await new Promise<void>((resolve) => {
    const tick = () => {
      if (opts.signal?.aborted) {
        resolve()
        return
      }
      i = Math.min(full.length, i + charsPerTick)
      setValue(full.slice(0, i))
      if (i >= full.length) {
        resolve()
        return
      }
      window.setTimeout(tick, tickMs)
    }
    window.setTimeout(tick, tickMs)
  })
}
