'use client'

import * as React from 'react'
import { createContext, useCallback, useContext, useMemo } from 'react'

import { cn } from '@/lib/utils'

type StepperOrientation = 'horizontal' | 'vertical'
type StepState = 'active' | 'completed' | 'inactive' | 'loading'

type StepIndicators = {
  active?: React.ReactNode
  completed?: React.ReactNode
  inactive?: React.ReactNode
  loading?: React.ReactNode
}

interface StepperContextValue {
  activeStep: number
  setActiveStep: (step: number) => void
  stepsCount: number
  orientation: StepperOrientation
  registerTrigger: (node: HTMLButtonElement | null) => void
  unregisterTrigger: (node: HTMLButtonElement) => void
  triggerNodes: HTMLButtonElement[]
  focusNext: (currentIdx: number) => void
  focusPrev: (currentIdx: number) => void
  focusFirst: () => void
  focusLast: () => void
  indicators: StepIndicators
}

interface StepItemContextValue {
  step: number
  state: StepState
  isDisabled: boolean
  isLoading: boolean
}

const StepperContext = createContext<StepperContextValue | undefined>(undefined)
const StepItemContext = createContext<StepItemContextValue | undefined>(undefined)

function useStepper() {
  const ctx = useContext(StepperContext)
  if (!ctx) throw new Error('useStepper must be used within a Stepper')
  return ctx
}

function useStepItem() {
  const ctx = useContext(StepItemContext)
  if (!ctx) throw new Error('useStepItem must be used within a StepperItem')
  return ctx
}

function countStepperItems(children: React.ReactNode): number {
  let n = 0
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return
    const dn = (child.type as { displayName?: string }).displayName
    if (dn === 'StepperItem') n += 1
    const nested = child.props.children as React.ReactNode
    if (nested) n += countStepperItems(nested)
  })
  return n
}

interface StepperProps extends React.HTMLAttributes<HTMLDivElement> {
  defaultValue?: number
  value?: number
  onValueChange?: (value: number) => void
  orientation?: StepperOrientation
  indicators?: StepIndicators
}

function Stepper({
  defaultValue = 1,
  value,
  onValueChange,
  orientation = 'horizontal',
  className,
  children,
  indicators = {},
  ...props
}: StepperProps) {
  const [activeStep, setActiveStep] = React.useState(defaultValue)
  const [triggerNodes, setTriggerNodes] = React.useState<HTMLButtonElement[]>([])

  const registerTrigger = useCallback((node: HTMLButtonElement | null) => {
    setTriggerNodes((prev) => {
      if (node && !prev.includes(node)) return [...prev, node]
      return prev
    })
  }, [])

  const unregisterTrigger = useCallback((node: HTMLButtonElement) => {
    setTriggerNodes((prev) => prev.filter((n) => n !== node))
  }, [])

  const handleSetActiveStep = useCallback(
    (step: number) => {
      if (value === undefined) setActiveStep(step)
      onValueChange?.(step)
    },
    [value, onValueChange],
  )

  const currentStep = value ?? activeStep

  const focusTrigger = useCallback((idx: number) => {
    const list = triggerNodes
    if (list.length === 0) return
    const i = ((idx % list.length) + list.length) % list.length
    list[i]?.focus()
  }, [triggerNodes])

  const focusNext = useCallback(
    (currentIdx: number) => focusTrigger((currentIdx + 1) % (triggerNodes.length || 1)),
    [focusTrigger, triggerNodes.length],
  )
  const focusPrev = useCallback(
    (currentIdx: number) => focusTrigger((currentIdx - 1 + triggerNodes.length) % (triggerNodes.length || 1)),
    [focusTrigger, triggerNodes.length],
  )
  const focusFirst = useCallback(() => focusTrigger(0), [focusTrigger])
  const focusLast = useCallback(() => focusTrigger(triggerNodes.length - 1), [focusTrigger, triggerNodes.length])

  const resolvedStepsCount = useMemo(() => countStepperItems(children), [children])

  const contextValue = useMemo<StepperContextValue>(
    () => ({
      activeStep: currentStep,
      setActiveStep: handleSetActiveStep,
      stepsCount: resolvedStepsCount,
      orientation,
      registerTrigger,
      unregisterTrigger,
      focusNext,
      focusPrev,
      focusFirst,
      focusLast,
      triggerNodes,
      indicators,
    }),
    [
      currentStep,
      handleSetActiveStep,
      orientation,
      registerTrigger,
      unregisterTrigger,
      focusNext,
      focusPrev,
      focusFirst,
      focusLast,
      triggerNodes,
      indicators,
      resolvedStepsCount,
    ],
  )

  return (
    <StepperContext.Provider value={contextValue}>
      <div
        role="tablist"
        aria-orientation={orientation}
        data-slot="stepper"
        className={cn('w-full', className)}
        data-orientation={orientation}
        {...props}
      >
        {children}
      </div>
    </StepperContext.Provider>
  )
}

interface StepperItemProps extends React.HTMLAttributes<HTMLDivElement> {
  step: number
  completed?: boolean
  disabled?: boolean
  loading?: boolean
}

function StepperItem({
  step,
  completed = false,
  disabled = false,
  loading = false,
  className,
  children,
  ...props
}: StepperItemProps) {
  const { activeStep } = useStepper()

  const isLoading = loading && step === activeStep

  const state: StepState = isLoading
    ? 'loading'
    : completed || step < activeStep
      ? 'completed'
      : activeStep === step
        ? 'active'
        : 'inactive'

  return (
    <StepItemContext.Provider value={{ step, state, isDisabled: disabled, isLoading }}>
      <div
        data-slot="stepper-item"
        className={cn(
          'group/step flex items-center justify-center group-data-[orientation=horizontal]/stepper-nav:flex-row group-data-[orientation=vertical]/stepper-nav:flex-col not-last:flex-1',
          className,
        )}
        data-state={state}
        {...(isLoading ? { 'data-loading': true } : {})}
        {...props}
      >
        {children}
      </div>
    </StepItemContext.Provider>
  )
}

StepperItem.displayName = 'StepperItem'

interface StepperTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean
}

function StepperTrigger({
  asChild = false,
  className,
  children,
  tabIndex,
  ...props
}: StepperTriggerProps) {
  const stepperCtx = useStepper()
  const {
    setActiveStep,
    activeStep,
    registerTrigger,
    unregisterTrigger,
    triggerNodes,
    focusNext,
    focusPrev,
    focusFirst,
    focusLast,
  } = stepperCtx
  const { state, step, isDisabled } = useStepItem()

  const isSelected = activeStep === step
  const id = `stepper-tab-${step}`
  const panelId = `stepper-panel-${step}`

  const btnRef = React.useRef<HTMLButtonElement>(null)

  React.useEffect(() => {
    const el = btnRef.current
    if (!el) return
    registerTrigger(el)
    return () => {
      unregisterTrigger(el)
    }
  }, [registerTrigger, unregisterTrigger])

  const myIdx = React.useMemo(() => triggerNodes.findIndex((n) => n === btnRef.current), [triggerNodes])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!triggerNodes.length) return
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault()
        if (myIdx !== -1) focusNext(myIdx)
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault()
        if (myIdx !== -1) focusPrev(myIdx)
        break
      case 'Home':
        e.preventDefault()
        focusFirst()
        break
      case 'End':
        e.preventDefault()
        focusLast()
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        setActiveStep(step)
        break
      default:
        break
    }
  }

  if (asChild) {
    return (
      <span data-slot="stepper-trigger" data-state={state} className={className}>
        {children}
      </span>
    )
  }

  return (
    <button
      ref={btnRef}
      type="button"
      role="tab"
      id={id}
      aria-selected={isSelected}
      aria-controls={panelId}
      tabIndex={typeof tabIndex === 'number' ? tabIndex : isSelected ? 0 : -1}
      data-slot="stepper-trigger"
      data-state={state}
      className={cn(
        'inline-flex cursor-pointer items-center gap-2 rounded-xl outline-none focus-visible:z-10 focus-visible:ring-[3px] focus-visible:ring-[color:color-mix(in_oklab,var(--blue)_55%,transparent)] disabled:pointer-events-none disabled:opacity-60 sm:gap-3',
        className,
      )}
      onClick={() => setActiveStep(step)}
      onKeyDown={handleKeyDown}
      disabled={isDisabled}
      {...props}
    >
      {children}
    </button>
  )
}

function StepperIndicator({
  children,
  className,
}: React.ComponentProps<'div'>) {
  const { state, isLoading } = useStepItem()
  const { indicators } = useStepper()

  const fallback =
    (isLoading && indicators.loading) ||
    (state === 'completed' && indicators.completed) ||
    (state === 'active' && indicators.active) ||
    (state === 'inactive' && indicators.inactive) ||
    null

  return (
    <div
      data-slot="stepper-indicator"
      data-state={state}
      className={cn(
        'relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[color:var(--line2)] bg-[color:var(--s4)] text-[11px] font-semibold tabular-nums text-[color:var(--t2)]',
        'data-[state=completed]:border-[color:var(--bb)] data-[state=completed]:bg-[color:var(--blue)] data-[state=completed]:text-white',
        'data-[state=active]:border-[color:var(--bb)] data-[state=active]:bg-[color:var(--bt)] data-[state=active]:text-[color:var(--blue)]',
        className,
      )}
    >
      <div className="absolute inset-0 flex items-center justify-center">{fallback ?? children}</div>
    </div>
  )
}

function StepperSeparator({ className }: React.ComponentProps<'div'>) {
  const { state } = useStepItem()

  return (
    <div
      data-slot="stepper-separator"
      data-state={state}
      className={cn(
        'm-1 rounded-full bg-[color:var(--line)] group-data-[orientation=vertical]/stepper-nav:h-10 group-data-[orientation=vertical]/stepper-nav:w-px group-data-[orientation=horizontal]/stepper-nav:h-px group-data-[orientation=horizontal]/stepper-nav:min-w-[12px] group-data-[orientation=horizontal]/stepper-nav:flex-1',
        state === 'completed' &&
          'bg-[color:color-mix(in_oklab,var(--blue)_45%,var(--line))]',
        className,
      )}
    />
  )
}

function StepperTitle({ children, className }: React.ComponentProps<'h3'>) {
  const { state } = useStepItem()

  return (
    <h3
      data-slot="stepper-title"
      data-state={state}
      className={cn(
        'text-[13px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] data-[state=inactive]:text-[color:var(--t2)]',
        className,
      )}
    >
      {children}
    </h3>
  )
}

function StepperDescription({ children, className }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="stepper-description"
      className={cn('text-[11px] leading-relaxed text-[color:var(--t2)] sm:text-[12px]', className)}
    >
      {children}
    </div>
  )
}

function StepperNav({ children, className }: React.ComponentProps<'nav'>) {
  const { activeStep, orientation } = useStepper()

  return (
    <nav
      data-slot="stepper-nav"
      data-state={activeStep}
      data-orientation={orientation}
      className={cn(
        'group/stepper-nav flex w-full gap-2 data-[orientation=horizontal]:flex-row data-[orientation=horizontal]:items-start data-[orientation=vertical]:flex-col',
        className,
      )}
    >
      {children}
    </nav>
  )
}

function StepperPanel({ children, className }: React.ComponentProps<'div'>) {
  const { activeStep } = useStepper()

  return (
    <div data-slot="stepper-panel" data-state={activeStep} className={cn('w-full', className)}>
      {children}
    </div>
  )
}

interface StepperContentProps extends React.ComponentProps<'div'> {
  value: number
  forceMount?: boolean
}

function StepperContent({ value, forceMount, children, className }: StepperContentProps) {
  const { activeStep } = useStepper()
  const isActive = value === activeStep

  if (!forceMount && !isActive) {
    return null
  }

  return (
    <div
      id={`stepper-panel-${value}`}
      role="tabpanel"
      aria-labelledby={`stepper-tab-${value}`}
      data-slot="stepper-content"
      className={cn('w-full', className, !isActive && forceMount && 'hidden')}
      hidden={!isActive && forceMount ? true : undefined}
    >
      {children}
    </div>
  )
}

export {
  useStepper,
  useStepItem,
  Stepper,
  StepperItem,
  StepperTrigger,
  StepperIndicator,
  StepperSeparator,
  StepperTitle,
  StepperDescription,
  StepperPanel,
  StepperContent,
  StepperNav,
  type StepperProps,
  type StepperItemProps,
  type StepperTriggerProps,
  type StepperContentProps,
}
