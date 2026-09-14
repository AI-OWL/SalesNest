'use client'

/**
 * @author: @emerald-ui
 * @description: Animated Dropdown with smooth transitions and click-outside behavior
 * @version: 1.0.0
 * @date: 2026-02-03
 * @license: MIT
 * @website: https://emerald-ui.com
 *
 * SalesNest: selection mode (+ optional search) for owner pages; portal so shell overflow
 * does not clip the animation.
 */

import * as React from 'react'
import { useState, useRef, useMemo, useEffect, useCallback, type FC, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Search, X } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function useClickOutside(
  refs: Array<React.RefObject<HTMLElement | null>>,
  handler: () => void,
) {
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const t = event.target as Node
      if (refs.every((r) => !r.current || !r.current.contains(t))) handler()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [refs, handler])
}

interface OnClickOutsideProps {
  children: ReactNode
  onClickOutside: () => void
  className?: string
}

const OnClickOutside: FC<OnClickOutsideProps> = ({ children, onClickOutside, className }) => {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const stableHandler = useCallback(onClickOutside, [onClickOutside])
  useClickOutside([wrapperRef], stableHandler)
  return (
    <div ref={wrapperRef} className={cn(className)}>
      {children}
    </div>
  )
}

/** Link-style demo item (emerald-ui original API). */
export interface AnimatedDropdownLinkItem {
  name: string
  link: string
}

/** Selection item for owner / app controls. */
export interface AnimatedDropdownItem {
  id: string
  label: string
  sublabel?: string
  icon?: React.ElementType
  color?: string
  disabled?: boolean
}

export interface AnimatedDropdownProps {
  items?: AnimatedDropdownLinkItem[]
  text?: string
  className?: string
  options?: AnimatedDropdownItem[]
  value?: string
  onChange?: (id: string) => void
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  variant?: 'boxed' | 'plain'
  showTriggerSublabel?: boolean
  align?: 'start' | 'center'
  /** Extra classes for the selection trigger button */
  triggerClassName?: string
  /** Render the menu in-place (needed inside dialogs so search can receive keys). */
  disablePortal?: boolean
}

const DEMO: AnimatedDropdownLinkItem[] = [
  { name: 'Documentation', link: '#' },
  { name: 'Components', link: '#' },
  { name: 'Examples', link: '#' },
  { name: 'GitHub', link: '#' },
]

const panelTransition = { duration: 0.22, ease: 'easeOut' as const }

const listVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.03 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, x: -20 },
  visible: { opacity: 1, x: 0 },
}

const panelClass = cn(
  'overflow-hidden rounded-[12px]',
  'border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'dark:border-[color:rgba(255,255,255,0.14)] dark:bg-[color:var(--s2)]',
  'shadow-lg',
)

const itemClass = cn(
  'inline-flex w-full items-center gap-2 px-3 py-2.5 text-sm text-left',
  'border-b border-[color:var(--line2)] last:border-b-0',
  'bg-transparent hover:bg-[color:var(--s3)]',
  'text-[color:var(--t1)] no-underline transition-colors duration-150',
)

export default function AnimatedDropdown({
  items = DEMO,
  text = 'Select Option',
  className,
  options,
  value = '',
  onChange,
  placeholder = 'Select…',
  searchPlaceholder,
  disabled = false,
  variant = 'boxed',
  showTriggerSublabel = true,
  align = 'start',
  triggerClassName,
  disablePortal = false,
}: AnimatedDropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [q, setQ] = useState('')
  const [mounted, setMounted] = useState(false)
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number } | null>(
    null,
  )
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const isSelection = Array.isArray(options)

  useEffect(() => setMounted(true), [])

  const close = useCallback(() => {
    setIsOpen(false)
    setQ('')
  }, [])

  useClickOutside([rootRef, panelRef], close)

  const selected = isSelection ? options.find((i) => i.id === value) : undefined

  const filteredOptions = useMemo(() => {
    if (!isSelection) return []
    const needle = q.trim().toLowerCase()
    if (!needle) return options
    return options.filter((i) =>
      [i.label, i.sublabel].filter(Boolean).join(' ').toLowerCase().includes(needle),
    )
  }, [isSelection, options, q])

  const measurePanel = useCallback(() => {
    const el = rootRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPanelPos({
      top: r.bottom + 8,
      left: r.left,
      width: Math.max(r.width, align === 'center' ? r.width : 180),
    })
  }, [align])

  function toggle() {
    if (disabled) return
    setIsOpen((v) => {
      const next = !v
      if (next) {
        measurePanel()
        if (searchPlaceholder) setTimeout(() => searchRef.current?.focus(), 60)
      } else {
        setQ('')
      }
      return next
    })
  }

  useEffect(() => {
    if (!isOpen) return
    const onMove = () => measurePanel()
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
  }, [isOpen, measurePanel])

  function handleSelect(id: string) {
    onChange?.(id)
    close()
  }

  // ── Link mode (emerald-ui demo API) ──────────────────────────
  if (!isSelection) {
    return (
      <MotionConfig reducedMotion="never">
        <OnClickOutside onClickOutside={close}>
          <div
            data-state={isOpen ? 'open' : 'closed'}
            className={cn('group relative inline-block', className)}
          >
            <Button
              variant="outline"
              aria-haspopup="listbox"
              aria-expanded={isOpen}
              onClick={toggle}
              className="gap-2"
            >
              <span>{text}</span>
              <motion.div
                animate={{ rotate: isOpen ? 180 : 0 }}
                transition={{ duration: 0.2, ease: 'easeInOut' }}
              >
                <ChevronDown className="h-5 w-5" />
              </motion.div>
            </Button>

            <AnimatePresence>
              {isOpen ? (
                <motion.div
                  key="link-panel"
                  role="listbox"
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={panelTransition}
                  className={cn(
                    'absolute left-1/2 top-[calc(100%+0.5rem)] z-50 w-fit min-w-full -translate-x-1/2',
                    panelClass,
                  )}
                >
                  <motion.div initial="hidden" animate="visible" variants={listVariants}>
                    {items.map((item, index) => (
                      <motion.a
                        key={`${item.name}-${index}`}
                        href={item.link}
                        variants={itemVariants}
                        className={itemClass}
                      >
                        {item.name}
                      </motion.a>
                    ))}
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </OnClickOutside>
      </MotionConfig>
    )
  }

  // ── Selection mode (owner pages) ─────────────────────────────
  const SelectedIcon = selected?.icon

  const searchField = searchPlaceholder ? (
    <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-2 dark:bg-[color:var(--s3)]">
      <div className="flex items-center gap-2 rounded-lg bg-[color:var(--s1)] px-2.5 py-1.5 dark:bg-[color:var(--s2)]">
        <Search className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
        <input
          ref={searchRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          placeholder={searchPlaceholder}
          className="w-full bg-transparent text-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)]"
        />
        {q ? (
          <button
            type="button"
            onClick={() => setQ('')}
            className="text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            tabIndex={-1}
          >
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  ) : null

  const optionsList = (
    <motion.div
      key={q || 'all'}
      initial="hidden"
      animate="visible"
      variants={listVariants}
      className="max-h-[260px] overflow-y-auto"
    >
      {filteredOptions.length === 0 ? (
        <p className="px-3 py-3 text-center text-sm text-[color:var(--t3)]">No results found.</p>
      ) : (
        filteredOptions.map((item) => {
          const Icon = item.icon
          const active = item.id === value
          return (
            <motion.button
              key={item.id}
              type="button"
              role="option"
              aria-selected={active}
              disabled={item.disabled}
              onClick={() => {
                if (!item.disabled) handleSelect(item.id)
              }}
              variants={itemVariants}
              className={cn(
                itemClass,
                active &&
                  'bg-[color:var(--bt)] font-medium dark:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s3))]',
                item.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              {Icon ? (
                <Icon
                  className="size-4 shrink-0"
                  style={item.color ? { color: item.color } : undefined}
                  aria-hidden
                />
              ) : null}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.label}</span>
                {item.sublabel ? (
                  <span className="block truncate text-[11px] text-[color:var(--t2)]">
                    {item.sublabel}
                  </span>
                ) : null}
              </span>
            </motion.button>
          )
        })
      )}
    </motion.div>
  )

  const panelInner = (
    <>
      {searchField}
      {optionsList}
    </>
  )

  const panel = !isOpen
    ? null
    : disablePortal
      ? (
          <AnimatePresence>
            <motion.div
              key="select-panel-inline"
              ref={panelRef}
              role="listbox"
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={panelTransition}
              className={cn(
                panelClass,
                'absolute left-0 top-[calc(100%+0.5rem)] z-[80] w-full origin-top',
              )}
            >
              {panelInner}
            </motion.div>
          </AnimatePresence>
        )
      : mounted && panelPos
        ? createPortal(
            <AnimatePresence>
              <motion.div
                key="select-panel"
                ref={panelRef}
                role="listbox"
                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                transition={panelTransition}
                style={{
                  position: 'fixed',
                  top: panelPos.top,
                  left: panelPos.left,
                  width: panelPos.width,
                  zIndex: 200,
                }}
                className={cn(panelClass, 'origin-top')}
              >
                {panelInner}
              </motion.div>
            </AnimatePresence>,
            document.body,
          )
        : null

  return (
    <MotionConfig reducedMotion="never">
      <div
        ref={rootRef}
        data-state={isOpen ? 'open' : 'closed'}
        className={cn('group relative w-full', className)}
      >
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={toggle}
          className={cn(
            'inline-flex w-full items-center justify-between gap-2 rounded-[10px] text-sm font-medium transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
            'disabled:pointer-events-none disabled:opacity-50',
            variant === 'plain'
              ? 'h-9 bg-transparent px-2 py-2 text-[13px] text-[color:var(--t1)] hover:bg-[color:var(--s3)]'
              : cn(
                  showTriggerSublabel ? 'min-h-10 py-2' : 'h-10 py-2',
                  'border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[color:var(--t1)]',
                  'dark:border-[color:rgba(255,255,255,0.14)] dark:bg-[color:var(--s3)]',
                  'hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:var(--s3)]',
                  'dark:hover:bg-[color:var(--s4)]',
                  isOpen && 'border-[color:var(--blue)]/50',
                ),
            triggerClassName,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {variant !== 'plain' && SelectedIcon ? (
              <SelectedIcon className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            ) : null}
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[13px] font-semibold leading-tight">
                {selected?.label ?? placeholder}
              </span>
              {showTriggerSublabel && selected?.sublabel && variant !== 'plain' ? (
                <span className="mt-0.5 block truncate text-[11px] font-normal leading-tight text-[color:var(--t2)]">
                  {selected.sublabel}
                </span>
              ) : null}
            </span>
          </span>
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="shrink-0"
          >
            <ChevronDown className="h-4 w-4 text-[color:var(--t2)]" />
          </motion.div>
        </button>
        {panel}
      </div>
    </MotionConfig>
  )
}

export { AnimatedDropdown }
