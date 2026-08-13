'use client'

import { useEffect, useRef } from 'react'
import { useTopLoader } from 'nextjs-toploader'
import { beginAppTopLoader, endAppTopLoader } from '@/lib/appTopLoaderGate'

const DONE_DELAY_MS = 120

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

  useEffect(() => {
    const release = () => {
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
      return release
    }

    if (!holdingRef.current) return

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
