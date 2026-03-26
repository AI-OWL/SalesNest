'use client'

import { useRef, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'

type VirtualScrollListProps<T> = {
  items: T[]
  estimateSize: number
  className?: string
  overscan?: number
  renderItem: (item: T, index: number) => ReactNode
  empty?: ReactNode
}

/**
 * Windowed list for long arrays (sessions, leaderboard rows, meetings).
 * Parent should set a fixed height on the scroll container via className.
 */
export function VirtualScrollList<T>({
  items,
  estimateSize,
  className = '',
  overscan = 6,
  renderItem,
  empty = null,
}: VirtualScrollListProps<T>) {
  const parentRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimateSize,
    overscan,
  })

  if (items.length === 0) {
    return <>{empty}</>
  }

  return (
    <div ref={parentRef} className={`overflow-auto ${className}`}>
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const item = items[virtualRow.index]
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              {renderItem(item, virtualRow.index)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
