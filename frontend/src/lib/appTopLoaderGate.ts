'use client'

import type { useTopLoader } from 'nextjs-toploader'

type TopLoaderApi = ReturnType<typeof useTopLoader>

/**
 * Shared depth counter so multiple callers (route loading, query fetch, auth)
 * can drive one NextTopLoader without leaving it stuck after a single done().
 */
let depth = 0

export function beginAppTopLoader(loader: TopLoaderApi) {
  depth += 1
  if (depth === 1) {
    try {
      loader.start()
    } catch {
      /* ignore */
    }
  }
}

export function endAppTopLoader(loader: TopLoaderApi) {
  if (depth <= 0) {
    depth = 0
    return
  }
  depth -= 1
  if (depth === 0) {
    try {
      loader.done()
    } catch {
      /* ignore */
    }
  }
}

/** Test / recovery helper — force-clear if the bar ever sticks. */
export function resetAppTopLoader(loader?: TopLoaderApi) {
  depth = 0
  if (!loader) return
  try {
    loader.done()
  } catch {
    /* ignore */
  }
}
