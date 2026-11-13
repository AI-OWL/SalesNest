'use client'

import { useEffect } from 'react'

const SECTION = '.cosmos-landing-screen'

/**
 * Dispatched on `[data-landing-story]` inside the current section before snapping.
 * Call `preventDefault()` to consume the gesture (advance an in-section story instead).
 */
export const LANDING_STORY_EVENT = 'landing-story-step'
export type LandingStoryEventDetail = { direction: 1 | -1 }

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function scroller(): HTMLElement {
  return document.querySelector<HTMLElement>('.cosmos-landing-root') ?? document.documentElement
}

function sections() {
  return [...document.querySelectorAll<HTMLElement>(SECTION)]
}

function nearestIndex(list: HTMLElement[]) {
  const y = scroller().scrollTop
  let best = 0
  let bestDist = Number.POSITIVE_INFINITY
  list.forEach((el, index) => {
    const dist = Math.abs(el.offsetTop - y)
    if (dist < bestDist) {
      bestDist = dist
      best = index
    }
  })
  return best
}

/** True when the wheel should stay inside a nested scroller (industry list, etc.). */
function nestedScrollAbsorbs(target: EventTarget | null, deltaY: number) {
  let el = target instanceof Element ? target : null
  while (el && el !== document.documentElement) {
    if (el.classList.contains('cosmos-landing-screen')) return false
    const style = window.getComputedStyle(el)
    const oy = style.overflowY
    if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && el.scrollHeight > el.clientHeight + 2) {
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2
      if (deltaY > 0 && !atBottom) return true
      if (deltaY < 0 && !atTop) return true
    }
    el = el.parentElement
  }
  return false
}

function storyAbsorbs(direction: 1 | -1) {
  const list = sections()
  const story = list[nearestIndex(list)]?.querySelector<HTMLElement>('[data-landing-story]')
  if (!story) return false
  const event = new CustomEvent<LandingStoryEventDetail>(LANDING_STORY_EVENT, {
    detail: { direction },
    cancelable: true,
  })
  return !story.dispatchEvent(event)
}

function go(direction: 1 | -1) {
  const list = sections()
  if (list.length === 0) return
  const next = Math.min(list.length - 1, Math.max(0, nearestIndex(list) + direction))
  list[next]?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
}

/**
 * One vertical scroll gesture moves exactly one landing section.
 * Touch swipes keep native snap. Nested overflow (lists) scrolls first.
 */
export function useLandingSectionSnap(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return undefined

    let locked = false
    let accumulated = 0
    let resetTimer = 0
    let unlockTimer = 0

    const release = () => {
      locked = false
      accumulated = 0
    }

    const settleNearest = () => {
      const list = sections()
      if (list.length === 0) return
      list[nearestIndex(list)]?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      })
    }

    const step = (direction: 1 | -1) => {
      if (locked || prefersReducedMotion()) return
      locked = true
      accumulated = 0
      if (!storyAbsorbs(direction)) go(direction)
      window.clearTimeout(unlockTimer)
      unlockTimer = window.setTimeout(() => {
        settleNearest()
        release()
      }, 720)
    }

    const onWheel = (event: WheelEvent) => {
      if (prefersReducedMotion()) return
      if (event.ctrlKey || event.metaKey) return
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      if (nestedScrollAbsorbs(event.target, event.deltaY)) return

      event.preventDefault()
      if (locked) return

      accumulated += event.deltaY
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        accumulated = 0
      }, 160)

      if (Math.abs(accumulated) < 28) return
      step(accumulated > 0 ? 1 : -1)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (prefersReducedMotion()) return
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return
        if (target.isContentEditable) return
      }
      if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault()
        step(1)
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault()
        step(-1)
      } else if (event.key === 'Home') {
        event.preventDefault()
        sections()[0]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      } else if (event.key === 'End') {
        event.preventDefault()
        const list = sections()
        list[list.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }

    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(resetTimer)
      window.clearTimeout(unlockTimer)
    }
  }, [enabled])
}
