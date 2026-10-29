'use client'

import { type ComponentProps, createContext, useContext, useMemo } from 'react'

import { cn } from '@/lib/utils'

export type FlipCardRotate = 'x' | 'y'

type FlipCardContextValue = {
  rotate: FlipCardRotate
}

const FlipCardContext = createContext<FlipCardContextValue | null>(null)

const ROTATE_DEG: Record<FlipCardRotate, string> = {
  x: 'rotateX(180deg)',
  y: 'rotateY(180deg)',
}

function useFlipCard() {
  const context = useContext(FlipCardContext)
  if (!context) {
    throw new Error('FlipCard.Front and FlipCard.Back must be used within <FlipCard>.')
  }
  return context
}

type FlipCardRootProps = ComponentProps<'div'> & {
  rotate?: FlipCardRotate
  /** Externally control the flip (e.g. keyboard focus, touch) instead of relying on CSS :hover alone. */
  flipped?: boolean
}

function FlipCardRoot({ rotate = 'y', flipped, className, children, ...props }: FlipCardRootProps) {
  const value = useMemo(() => ({ rotate }), [rotate])
  const hoverClass =
    rotate === 'y'
      ? 'group-hover/card:[transform:rotateY(180deg)] group-focus-within/card:[transform:rotateY(180deg)]'
      : 'group-hover/card:[transform:rotateX(180deg)] group-focus-within/card:[transform:rotateX(180deg)]'

  return (
    <FlipCardContext.Provider value={value}>
      <div className={cn('group/card h-72 w-56 [perspective:1200px]', className)} {...props}>
        <div
          className={cn(
            'relative h-full rounded-2xl transition-transform duration-500 ease-out [transform-style:preserve-3d] will-change-transform motion-reduce:transition-none',
            hoverClass,
          )}
          style={flipped ? { transform: ROTATE_DEG[rotate] } : undefined}
        >
          {children}
        </div>
      </div>
    </FlipCardContext.Provider>
  )
}

type FlipCardFaceProps = ComponentProps<'div'>

function FlipCardFront({ className, ...props }: FlipCardFaceProps) {
  useFlipCard()

  return <div className={cn('absolute inset-0 [backface-visibility:hidden]', className)} {...props} />
}

function FlipCardBack({ className, ...props }: FlipCardFaceProps) {
  const { rotate } = useFlipCard()

  return (
    <div
      className={cn(
        'absolute inset-0 [backface-visibility:hidden]',
        rotate === 'y' ? '[transform:rotateY(180deg)]' : '[transform:rotateX(180deg)]',
        className,
      )}
      {...props}
    />
  )
}

const FlipCard = Object.assign(FlipCardRoot, {
  Front: FlipCardFront,
  Back: FlipCardBack,
}) as typeof FlipCardRoot & {
  Front: typeof FlipCardFront
  Back: typeof FlipCardBack
}

export default FlipCard
export { FlipCard, FlipCardBack, FlipCardFront, FlipCardRoot }
