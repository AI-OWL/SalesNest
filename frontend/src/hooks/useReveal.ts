'use client'

import { useEffect, type RefObject } from 'react'

/**
 * Reveal-on-scroll. When `scrollRootRef` is set (e.g. marketing snap scroller),
 * intersection is measured against that element instead of the viewport.
 */
export function useReveal(
  selector = '.obsidian-cosmos .reveal',
  scrollRootRef?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    let cancelled = false
    let observer: IntersectionObserver | null = null
    const id = requestAnimationFrame(() => {
      if (cancelled) return
      const els = document.querySelectorAll<HTMLElement>(selector)
      const root = scrollRootRef?.current ?? null
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('in')
              observer?.unobserve(e.target)
            }
          })
        },
        {
          threshold: root ? 0.2 : 0.18,
          root: root ?? undefined,
          rootMargin: root ? '0px 0px -6% 0px' : '0px 0px -8% 0px',
        },
      )
      els.forEach((el) => observer?.observe(el))
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(id)
      observer?.disconnect()
    }
  }, [selector, scrollRootRef])
}
