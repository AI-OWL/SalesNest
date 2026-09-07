'use client'

import { useEffect, useRef } from 'react'
import { useTopLoader } from 'nextjs-toploader'
import { beginAppTopLoader, endAppTopLoader } from '@/lib/appTopLoaderGate'

const DONE_DELAY_MS = 120
/** nextjs-toploader patches history.pushState/replaceState to call done() — re-assert while we hold. */
const KEEP_ALIVE_MS = 250

/**
 * Keeps the global top progress bar in sync with a boolean loading flag.
 * Always finishes this caller's hold on deactivate or unmount.
 */
export function useAppTopLoader(active: boolean) {
  const loader = useTopLoader()
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const holdingRef = useRef(false)
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const keepAliveRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    const clearKeepAlive = () => {
      if (keepAliveRef.current) {
        clearInterval(keepAliveRef.current)
        keepAliveRef.current = null
      }
    }

    const release = () => {
      clearKeepAlive()
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current)
        doneTimerRef.current = null
      }
      if (!holdingRef.current) return
      holdingRef.current = false
      endAppTopLoader(loaderRef.current)
    }

    if (active) {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current)
        doneTimerRef.current = null
      }
      if (!holdingRef.current) {
        holdingRef.current = true
        beginAppTopLoader(loaderRef.current)
      }
      clearKeepAlive()
      keepAliveRef.current = setInterval(() => {
        if (!holdingRef.current) return
        try {
          if (!loaderRef.current.isStarted()) {
            loaderRef.current.start()
          }
        } catch {
          /* ignore */
        }
      }, KEEP_ALIVE_MS)
      return release
    }

    if (!holdingRef.current) {
      clearKeepAlive()
      return
    }

    doneTimerRef.current = setTimeout(release, DONE_DELAY_MS)
    return () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current)
        doneTimerRef.current = null
      }
    }
  }, [active])

  useEffect(() => {
    return () => {
      if (keepAliveRef.current) {
        clearInterval(keepAliveRef.current)
        keepAliveRef.current = null
      }
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current)
        doneTimerRef.current = null
      }
      if (holdingRef.current) {
        holdingRef.current = false
        endAppTopLoader(loaderRef.current)
      }
    }
  }, [])
}
