"use client"

import * as React from "react"
import { motion, AnimatePresence, MotionConfig } from "framer-motion"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

// Custom hook for click outside detection
function useClickAway(
  ref: React.RefObject<HTMLElement | null>,
  handler: (event: MouseEvent | TouchEvent) => void,
) {
  React.useEffect(() => {
    const listener = (event: MouseEvent | TouchEvent) => {
      if (!ref.current || ref.current.contains(event.target as Node)) return
      handler(event)
    }
    document.addEventListener("mousedown", listener)
    document.addEventListener("touchstart", listener)
    return () => {
      document.removeEventListener("mousedown", listener)
      document.removeEventListener("touchstart", listener)
    }
  }, [ref, handler])
}

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { when: "beforeChildren", staggerChildren: 0.05 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: -6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.25, 0.1, 0.25, 1] as const },
  },
}

// ─── Types ───────────────────────────────────────────────────

export interface FluidDropdownItem {
  id: string
  label: string
  sublabel?: string
  /** Rendered before the label — pass a lucide icon component */
  icon?: React.ElementType
  /** Hex / CSS colour used for the icon accent on hover */
  color?: string
}

export interface FluidDropdownProps {
  items: FluidDropdownItem[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  className?: string
  /** Borderless single-line trigger for sidebar use. */
  variant?: "boxed" | "plain"
  showTriggerSublabel?: boolean
}

// ─── Icon wrapper with colour-pop on hover ────────────────────

function IconWrapper({
  icon: Icon,
  isHovered,
  color,
}: {
  icon: React.ElementType
  isHovered: boolean
  color?: string
}) {
  if (!Icon) return null
  return (
    <motion.span
      className="relative flex h-4 w-4 shrink-0 mr-2.5"
      animate={isHovered ? { scale: 1.18 } : { scale: 1 }}
      transition={{ duration: 0.15 }}
    >
      <Icon className="h-4 w-4" />
      {isHovered && color && (
        <motion.span
          className="absolute inset-0 flex items-center justify-center"
          style={{ color }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
        >
          <Icon className="h-4 w-4" strokeWidth={2.2} />
        </motion.span>
      )}
    </motion.span>
  )
}

// ─── Main fluid dropdown ──────────────────────────────────────

export function FluidDropdown({
  items,
  value,
  onChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  disabled = false,
  className,
  variant = "boxed",
  showTriggerSublabel = true,
}: FluidDropdownProps) {
  const [isOpen, setIsOpen] = React.useState(false)
  const [q, setQ] = React.useState("")
  const [hoveredId, setHoveredId] = React.useState<string | null>(null)
  const dropdownRef = React.useRef<HTMLDivElement>(null)
  const searchRef = React.useRef<HTMLInputElement>(null)

  useClickAway(dropdownRef, () => {
    setIsOpen(false)
    setQ("")
  })

  const selected = items.find((i) => i.id === value)

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return items
    return items.filter((i) =>
      [i.label, i.sublabel].filter(Boolean).join(" ").toLowerCase().includes(needle),
    )
  }, [items, q])

  function handleOpen() {
    if (disabled) return
    setIsOpen((v) => !v)
    if (!isOpen) {
      setTimeout(() => searchRef.current?.focus(), 60)
    } else {
      setQ("")
    }
  }

  function handleSelect(id: string) {
    onChange(id)
    setIsOpen(false)
    setQ("")
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      setIsOpen(false)
      setQ("")
    }
  }

  // For the sliding highlight, compute the index within the filtered list
  const hoveredOrSelectedIdx = filtered.findIndex(
    (i) => i.id === (hoveredId ?? value),
  )

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={dropdownRef}
        className={cn("relative w-full", className)}
        onKeyDown={handleKeyDown}
      >
        {/* Trigger */}
        <button
          type="button"
          onClick={handleOpen}
          disabled={disabled}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={cn(
            "flex w-full items-center justify-between gap-2",
            "text-left font-medium text-[color:var(--t1)]",
            "transition-colors duration-150",
            variant === "plain"
              ? "h-9 rounded-lg bg-transparent px-2 py-2 text-[13px] hover:bg-[color:var(--s3)]"
              : cn(
                  "rounded-[10px] border border-[color:var(--line2)]",
                  "bg-[color:var(--s3)] px-2.5 py-2 text-[12px]",
                  "hover:border-[color:rgba(255,255,255,0.12)] hover:bg-[color:var(--s4)]",
                  isOpen && "border-[color:var(--blue)]/50 ring-1 ring-[color:var(--blue)]/20",
                ),
            isOpen && variant === "plain" && "bg-[color:var(--s3)]",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <span className="flex min-w-0 flex-1 items-center">
            {variant !== "plain" && selected?.icon && (
              <IconWrapper
                icon={selected.icon}
                isHovered={false}
                color={selected.color}
              />
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                {selected?.label ?? placeholder}
              </span>
              {showTriggerSublabel && selected?.sublabel && variant !== "plain" && (
                <span className="block truncate text-[10px] text-[color:var(--t3)]">
                  {selected.sublabel}
                </span>
              )}
            </span>
          </span>
          <motion.span
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="flex shrink-0 items-center justify-center"
          >
            <ChevronDown className="h-3.5 w-3.5 text-[color:var(--t3)]" aria-hidden />
          </motion.span>
        </button>

        {/* Dropdown panel */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{
                opacity: 1,
                height: "auto",
                transition: { type: "spring", stiffness: 500, damping: 30, mass: 1 },
              }}
              exit={{
                opacity: 0,
                height: 0,
                transition: { type: "spring", stiffness: 500, damping: 30, mass: 1 },
              }}
              className="absolute left-0 right-0 top-full z-[300] mt-1.5 overflow-hidden"
            >
              <div
                className={cn(
                  "w-full rounded-[12px] border border-[color:var(--line2)]",
                  "bg-[color:var(--s2)] shadow-[0_8px_32px_rgba(0,0,0,0.45)]",
                )}
              >
                {/* Search */}
                <div className="border-b border-[color:var(--line2)] px-2.5 py-2">
                  <div className="flex items-center gap-2 rounded-[8px] bg-[color:var(--s3)] px-2.5 py-1.5">
                    <svg
                      className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                      aria-hidden
                    >
                      <circle cx="11" cy="11" r="8" />
                      <path d="M21 21l-4.35-4.35" />
                    </svg>
                    <input
                      ref={searchRef}
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder={searchPlaceholder}
                      className="w-full bg-transparent text-[12px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
                    />
                    {q && (
                      <button
                        type="button"
                        onClick={() => setQ("")}
                        className="text-[color:var(--t3)] hover:text-[color:var(--t1)]"
                        tabIndex={-1}
                      >
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
                          <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>

                {/* Items */}
                <motion.div
                  role="listbox"
                  className="relative max-h-[220px] overflow-y-auto p-1.5"
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                >
                  {/* Sliding highlight */}
                  {hoveredOrSelectedIdx >= 0 && filtered.length > 0 && (
                    <motion.div
                      className="pointer-events-none absolute inset-x-1.5 rounded-[8px] bg-[color:var(--s3)]"
                      layoutId="fluid-hover"
                      animate={{
                        y: hoveredOrSelectedIdx * 40,
                        height: 40,
                      }}
                      transition={{ type: "spring", bounce: 0.15, duration: 0.4 }}
                    />
                  )}

                  {filtered.length === 0 ? (
                    <motion.p
                      variants={itemVariants}
                      className="px-3 py-4 text-center text-[12px] text-[color:var(--t3)]"
                    >
                      No results found.
                    </motion.p>
                  ) : (
                    filtered.map((item) => (
                      <motion.button
                        key={item.id}
                        role="option"
                        aria-selected={item.id === value}
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        onMouseEnter={() => setHoveredId(item.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        variants={itemVariants}
                        whileTap={{ scale: 0.98 }}
                        className={cn(
                          "relative flex h-10 w-full items-center rounded-[8px] px-2.5",
                          "text-[12px] transition-colors duration-100",
                          "focus:outline-none",
                          item.id === value || hoveredId === item.id
                            ? "text-[color:var(--t1)]"
                            : "text-[color:var(--t2)]",
                        )}
                      >
                        {item.icon && (
                          <IconWrapper
                            icon={item.icon}
                            isHovered={hoveredId === item.id}
                            color={item.color}
                          />
                        )}
                        <span className="min-w-0 flex-1 text-left">
                          <span className="block truncate font-medium">{item.label}</span>
                          {item.sublabel && (
                            <span className="block truncate text-[10px] text-[color:var(--t3)]">
                              {item.sublabel}
                            </span>
                          )}
                        </span>
                        {item.id === value && (
                          <svg
                            className="ml-2 h-3.5 w-3.5 shrink-0 text-[color:var(--blue)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            aria-hidden
                          >
                            <path d="M20 6L9 17l-5-5" />
                          </svg>
                        )}
                      </motion.button>
                    ))
                  )}
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
