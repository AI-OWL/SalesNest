'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ElementType, MouseEvent } from 'react'
import { ArrowRight, Link2, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface TimelineItem {
  id: number
  title: string
  date: string
  content: string
  category: string
  icon: ElementType
  relatedIds: number[]
  status: 'completed' | 'in-progress' | 'pending'
  energy: number
}

interface RadialOrbitalTimelineProps {
  timelineData: TimelineItem[]
  className?: string
}

export default function RadialOrbitalTimeline({ timelineData, className }: RadialOrbitalTimelineProps) {
  const [expandedItems, setExpandedItems] = useState<Record<number, boolean>>({})
  const [rotationAngle, setRotationAngle] = useState<number>(0)
  const [autoRotate, setAutoRotate] = useState<boolean>(true)
  const [pulseEffect, setPulseEffect] = useState<Record<number, boolean>>({})
  const [activeNodeId, setActiveNodeId] = useState<number | null>(null)
  const [orbitRadius, setOrbitRadius] = useState<number>(190)
  const containerRef = useRef<HTMLDivElement>(null)
  const orbitRef = useRef<HTMLDivElement>(null)
  const nodeRefs = useRef<Record<number, HTMLDivElement | null>>({})

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      const next = Math.max(120, Math.min(220, Math.round(Math.min(rect.width, rect.height) * 0.34)))
      setOrbitRadius(next)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const handleContainerClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === containerRef.current || e.target === orbitRef.current) {
      setExpandedItems({})
      setActiveNodeId(null)
      setPulseEffect({})
      setAutoRotate(true)
    }
  }

  const getRelatedItems = (itemId: number): number[] => {
    const currentItem = timelineData.find((item) => item.id === itemId)
    return currentItem ? currentItem.relatedIds : []
  }

  const centerViewOnNode = (nodeId: number) => {
    if (!nodeRefs.current[nodeId]) return
    const nodeIndex = timelineData.findIndex((item) => item.id === nodeId)
    const totalNodes = timelineData.length
    const targetAngle = (nodeIndex / totalNodes) * 360
    setRotationAngle(270 - targetAngle)
  }

  const toggleItem = (id: number) => {
    setExpandedItems((prev) => {
      const newState = { ...prev }
      Object.keys(newState).forEach((key) => {
        if (Number(key) !== id) newState[Number(key)] = false
      })

      newState[id] = !prev[id]
      if (!prev[id]) {
        setActiveNodeId(id)
        setAutoRotate(false)

        const relatedItems = getRelatedItems(id)
        const nextPulse: Record<number, boolean> = {}
        relatedItems.forEach((relId) => {
          nextPulse[relId] = true
        })
        setPulseEffect(nextPulse)
        centerViewOnNode(id)
      } else {
        setActiveNodeId(null)
        setAutoRotate(true)
        setPulseEffect({})
      }
      return newState
    })
  }

  useEffect(() => {
    let rotationTimer: ReturnType<typeof setInterval> | null = null
    if (autoRotate) {
      rotationTimer = setInterval(() => {
        setRotationAngle((prev) => Number(((prev + 0.25) % 360).toFixed(3)))
      }, 50)
    }
    return () => {
      if (rotationTimer) clearInterval(rotationTimer)
    }
  }, [autoRotate])

  const isRelatedToActive = (itemId: number): boolean => {
    if (!activeNodeId) return false
    return getRelatedItems(activeNodeId).includes(itemId)
  }

  const nodes = useMemo(() => timelineData, [timelineData])
  const activeItem = useMemo(
    () => timelineData.find((item) => item.id === activeNodeId) ?? null,
    [timelineData, activeNodeId],
  )

  const calculateNodePosition = (index: number, total: number) => {
    const angle = ((index / total) * 360 + rotationAngle) % 360
    const radian = (angle * Math.PI) / 180
    const x = orbitRadius * Math.cos(radian)
    const y = orbitRadius * Math.sin(radian)
    const zIndex = Math.round(100 + 40 * Math.cos(radian))
    const opacity = Math.max(0.45, Math.min(1, 0.4 + 0.6 * ((1 + Math.sin(radian)) / 2)))
    return { x, y, zIndex, opacity }
  }

  return (
    <div
      className={cn(
        'relative w-full overflow-visible bg-transparent',
        className,
      )}
      ref={containerRef}
      onClick={handleContainerClick}
    >
      <div className="pointer-events-none absolute left-[18%] top-[26%] h-52 w-52 rounded-full bg-[color:color-mix(in_oklab,var(--brand)_8%,transparent)] blur-3xl" />
      <div className="pointer-events-none absolute bottom-[22%] right-[14%] h-56 w-56 rounded-full bg-[color:color-mix(in_oklab,var(--brand)_10%,transparent)] blur-3xl" />
      <div className="relative h-full min-h-[420px] w-full">
        <div
          className="absolute inset-0 flex items-center justify-center"
          ref={orbitRef}
          style={{ perspective: '1000px' }}
        >
          <div className="absolute h-16 w-16 animate-pulse rounded-full bg-[color:var(--brand)] opacity-90" />
          <div className="absolute h-24 w-24 animate-ping rounded-full border border-[color:color-mix(in_oklab,var(--brand)_26%,var(--border))] opacity-60" />
          <div className="absolute h-[min(76vw,520px)] w-[min(76vw,520px)] rounded-full border border-[color:var(--border)]" />

          {nodes.map((item, index) => {
            const position = calculateNodePosition(index, nodes.length)
            const isExpanded = expandedItems[item.id]
            const isRelated = isRelatedToActive(item.id)
            const isPulsing = pulseEffect[item.id]
            const Icon = item.icon

            return (
              <div
                key={item.id}
                ref={(el) => {
                  nodeRefs.current[item.id] = el
                }}
                className="absolute cursor-pointer transition-all duration-700"
                style={{
                  transform: `translate(${position.x}px, ${position.y}px)`,
                  zIndex: isExpanded ? 200 : position.zIndex,
                  opacity: isExpanded ? 1 : position.opacity,
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleItem(item.id)
                }}
              >
                <div
                  className={cn('absolute -inset-1 rounded-full', isPulsing ? 'animate-pulse duration-1000' : '')}
                  style={{
                    background: 'radial-gradient(circle, color-mix(in oklab, var(--brand) 18%, transparent) 0%, transparent 70%)',
                    width: `${item.energy * 0.5 + 40}px`,
                    height: `${item.energy * 0.5 + 40}px`,
                    left: `-${(item.energy * 0.5 + 40 - 40) / 2}px`,
                    top: `-${(item.energy * 0.5 + 40 - 40) / 2}px`,
                  }}
                />

                <div
                  className={cn(
                    'h-10 w-10 rounded-full border-2 transition-all duration-300 flex items-center justify-center',
                    isExpanded
                      ? 'scale-150 border-[color:var(--brand)] bg-[color:var(--bg2)] text-[color:var(--text)] shadow-lg shadow-[color:color-mix(in_oklab,var(--brand)_18%,transparent)]'
                      : isRelated
                        ? 'animate-pulse border-[color:var(--brand)] bg-[color:color-mix(in_oklab,var(--brand)_16%,var(--bg2))] text-[color:var(--text)]'
                        : 'border-[color:var(--border-hover)] bg-[color:var(--bg2)] text-[color:var(--text)]',
                  )}
                >
                  <Icon size={16} />
                </div>

                <div
                  className={cn(
                    'absolute top-12 whitespace-nowrap text-xs font-semibold tracking-wider transition-all duration-300',
                    isExpanded ? 'scale-125 text-[color:var(--text)]' : 'text-[color:var(--text-60)]',
                  )}
                >
                  {item.title}
                </div>

              </div>
            )
          })}
        </div>

        {activeItem ? (
          <div className="pointer-events-none absolute bottom-4 left-1/2 z-[260] w-full max-w-2xl -translate-x-1/2 px-4">
            <div className="pointer-events-auto rounded-2xl border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_88%,transparent)] p-4 shadow-[0_14px_40px_color-mix(in_oklab,var(--text)_12%,transparent)] backdrop-blur-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.24em] text-[color:var(--text-40)]">{activeItem.status}</p>
                  <p className="mt-1 text-sm font-semibold text-[color:var(--text)]">{activeItem.title}</p>
                </div>
                <span className="font-mono text-[11px] text-[color:var(--text-40)]">{activeItem.date}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[color:var(--text-subhead)]">{activeItem.content}</p>

              <div className="mt-3 flex items-center justify-between text-[11px] text-[color:var(--text-60)]">
                <span className="inline-flex items-center gap-1">
                  <Zap size={10} />
                  Energy
                </span>
                <span className="font-mono">{activeItem.energy}%</span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[color:var(--bg4)]">
                <div
                  className="h-full bg-[color:var(--brand)]"
                  style={{ width: `${activeItem.energy}%` }}
                />
              </div>

              {activeItem.relatedIds.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[color:var(--text-40)]">
                    <Link2 size={10} />
                    Connected
                  </span>
                  {activeItem.relatedIds.map((relatedId) => {
                    const relatedItem = timelineData.find((i) => i.id === relatedId)
                    return (
                      <Button
                        key={relatedId}
                        variant="ghost"
                        size="sm"
                        className="h-6 rounded-full bg-[color:var(--bg3)] px-2.5 py-0 text-[11px] text-[color:var(--text-subhead)] hover:bg-[color:var(--bg4)] hover:text-[color:var(--text)]"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleItem(relatedId)
                        }}
                      >
                        {relatedItem?.title}
                        <ArrowRight size={8} className="ml-1 text-[color:var(--text-40)]" />
                      </Button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
