'use client'

import { useEffect, useRef } from 'react'

/** Scroll container for snap landing (`.cosmos-landing-root`). */
export function useLandingScrollRoot() {
  const ref = useRef<HTMLElement | null>(null)
  useEffect(() => {
    ref.current = document.querySelector<HTMLElement>('.cosmos-landing-root')
  }, [])
  return ref
}
