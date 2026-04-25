'use client'

import { useCallback, useEffect, useRef } from 'react'

/** SalesNest teal — wave strokes stay on-brand */
const TEAL_HUE = 168
const TEAL_SAT = 72
const TEAL_LIGHT = 55

type Vec2 = { x: number; y: number }

const physics = {
  friction: 0.5,
  trails: 48,
  size: 48,
  dampening: 0.025,
  tension: 0.99,
} as const

/** Smooth hue / alpha wobble for the stroke (replaces broken minified `n` oscillator). */
class HueOscillator {
  phase = 0
  readonly frequency: number
  readonly amplitude: number
  readonly offset: number

  constructor(opts?: { phase?: number; frequency?: number; amplitude?: number; offset?: number }) {
    this.phase = opts?.phase ?? Math.random() * Math.PI * 2
    this.frequency = opts?.frequency ?? 0.0014
    this.amplitude = opts?.amplitude ?? 6
    this.offset = opts?.offset ?? 0
  }

  tick() {
    this.phase += this.frequency
    return this.offset + Math.sin(this.phase) * this.amplitude
  }
}

class Node {
  x = 0
  y = 0
  vx = 0
  vy = 0
}

class RibbonLine {
  readonly nodes: Node[]
  readonly spring: number
  readonly friction: number

  constructor(origin: Vec2, springBase: number, trailIndex: number, trailTotal: number) {
    this.spring = springBase + 0.1 * Math.random() - 0.05 + (trailIndex / trailTotal) * 0.025
    this.friction = physics.friction + 0.01 * Math.random() - 0.005
    this.nodes = []
    for (let i = 0; i < physics.size; i++) {
      const n = new Node()
      n.x = origin.x
      n.y = origin.y
      this.nodes.push(n)
    }
  }

  update(target: Vec2) {
    let spring = this.spring
    const head = this.nodes[0]
    head.vx += (target.x - head.x) * spring
    head.vy += (target.y - head.y) * spring

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i]
      if (i > 0) {
        const prev = this.nodes[i - 1]
        node.vx += (prev.x - node.x) * spring
        node.vy += (prev.y - node.y) * spring
        node.vx += prev.vx * physics.dampening
        node.vy += prev.vy * physics.dampening
      }
      node.vx *= this.friction
      node.vy *= this.friction
      node.x += node.vx
      node.y += node.vy
      spring *= physics.tension
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const first = this.nodes[0]
    let cx = first.x
    let cy = first.y
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    const last = this.nodes.length - 2
    for (let a = 1; a < last; a++) {
      const cur = this.nodes[a]
      const nxt = this.nodes[a + 1]
      cx = 0.5 * (cur.x + nxt.x)
      cy = 0.5 * (cur.y + nxt.y)
      ctx.quadraticCurveTo(cur.x, cur.y, cx, cy)
    }
    const a = last
    const cur = this.nodes[a]
    const nxt = this.nodes[a + 1]
    ctx.quadraticCurveTo(cur.x, cur.y, nxt.x, nxt.y)
    ctx.stroke()
    ctx.closePath()
  }
}

export type CtaStringWavesCanvasProps = {
  className?: string
  /** Lower = fewer ribbons (better on low-end devices) */
  trailScale?: number
}

/**
 * Interactive “string” ribbons — physics ported from the provided canvas snippet,
 * rewritten in TypeScript with proper lifecycle (no globals, no `getElementById`).
 * Mouse/touch position is tracked relative to the parent section; ribbons follow the pointer.
 */
export function CtaStringWavesCanvas({ className, trailScale = 1 }: CtaStringWavesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const runningRef = useRef(false)
  const rafRef = useRef<number>(0)
  const linesRef = useRef<RibbonLine[]>([])
  const posRef = useRef<Vec2>({ x: 0, y: 0 })
  const hueOscRef = useRef<HueOscillator | null>(null)

  const initLines = useCallback((origin: Vec2) => {
    const trails = Math.max(16, Math.round(physics.trails * trailScale))
    const lines: RibbonLine[] = []
    for (let i = 0; i < trails; i++) {
      lines.push(new RibbonLine(origin, 0.45 + (i / trails) * 0.025, i, trails))
    }
    linesRef.current = lines
  }, [trailScale])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

    if (reducedMotion) {
      return
    }

    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const parent = canvas.parentElement
    if (!parent) return

    hueOscRef.current = new HueOscillator({
      phase: Math.random() * Math.PI * 2,
      amplitude: 10,
      frequency: 0.0012,
      offset: TEAL_HUE,
    })

    const resize = () => {
      const rect = parent.getBoundingClientRect()
      const w = Math.max(1, Math.floor(rect.width))
      const h = Math.max(1, Math.floor(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      posRef.current = { x: w / 2, y: h / 2 }
      initLines(posRef.current)
    }

    const setPointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect()
      posRef.current = {
        x: clientX - rect.left,
        y: clientY - rect.top,
      }
    }

    const onMove = (e: MouseEvent) => {
      setPointer(e.clientX, e.clientY)
    }

    const onTouch = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        setPointer(e.touches[0].clientX, e.touches[0].clientY)
      }
    }

    const ro = new ResizeObserver(resize)
    ro.observe(parent)
    resize()

    parent.addEventListener('mousemove', onMove, { passive: true })
    parent.addEventListener('touchmove', onTouch, { passive: true })
    parent.addEventListener('touchstart', onTouch, { passive: true })

    runningRef.current = true

    const render = () => {
      if (!runningRef.current) return
      const w = canvas.clientWidth
      const h = canvas.clientHeight

      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'

      const hueShift = hueOscRef.current?.tick() ?? TEAL_HUE
      const alpha = 0.018 + 0.01 * Math.sin((performance.now() / 1000) * 0.8)
      ctx.strokeStyle = `hsla(${Math.round(hueShift)}, ${TEAL_SAT}%, ${TEAL_LIGHT}%, ${alpha})`
      ctx.lineWidth = 9

      for (const line of linesRef.current) {
        line.update(posRef.current)
        line.draw(ctx)
      }

      rafRef.current = requestAnimationFrame(render)
    }

    rafRef.current = requestAnimationFrame(render)

    return () => {
      runningRef.current = false
      cancelAnimationFrame(rafRef.current)
      ro.disconnect()
      parent.removeEventListener('mousemove', onMove)
      parent.removeEventListener('touchmove', onTouch)
      parent.removeEventListener('touchstart', onTouch)
    }
  }, [initLines])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  )
}
