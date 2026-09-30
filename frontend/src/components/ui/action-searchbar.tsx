"use client"

import { useEffect, useId, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Search, X } from "lucide-react"
import { cn } from "@/lib/utils"

function useDebounce<T>(value: T, delay = 200): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

export interface Action {
  id: string
  label: string
  icon?: ReactNode
  description?: string
  short?: string
  end?: string
}

interface ActionSearchBarProps {
  actions: Action[]
  placeholder?: string
  label?: string
  onSelect: (action: Action) => void
  onQueryChange?: (query: string) => void
  /** Keep the result list open. Used when the search is the whole panel. */
  alwaysOpen?: boolean
  className?: string
  listClassName?: string
  empty?: (query: string) => ReactNode
}

export function ActionSearchBar({
  actions,
  placeholder = "Search",
  label = "Search",
  onSelect,
  onQueryChange,
  alwaysOpen = false,
  className,
  listClassName,
  empty,
}: ActionSearchBarProps) {
  const listId = useId()
  const [query, setQuery] = useState("")
  const [isFocused, setIsFocused] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const debouncedQuery = useDebounce(query, 200)
  const normalizedQuery = debouncedQuery.toLowerCase().trim()
  const matches = normalizedQuery
    ? actions.filter((action) => action.label.toLowerCase().includes(normalizedQuery))
    : actions
  const open = alwaysOpen || isFocused
  const nothingFound = normalizedQuery.length > 0 && matches.length === 0

  useEffect(() => {
    setActiveIndex(0)
  }, [normalizedQuery, matches.length])

  function updateQuery(value: string) {
    setQuery(value)
    onQueryChange?.(value)
  }

  function choose(action: Action) {
    onSelect(action)
  }

  return (
    <div className={cn("flex min-h-0 w-full flex-col", alwaysOpen && "h-full", className)}>
      <label className="sr-only" htmlFor={`${listId}-search`}>
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--text-40)]"
          aria-hidden
        />
        <input
          id={`${listId}-search`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && matches[activeIndex] ? `${listId}-${matches[activeIndex].id}` : undefined}
          placeholder={placeholder}
          value={query}
          onChange={(event) => updateQuery(event.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            if (!alwaysOpen) setTimeout(() => setIsFocused(false), 180)
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault()
              setActiveIndex((index) => Math.min(index + 1, Math.max(matches.length - 1, 0)))
            } else if (event.key === "ArrowUp") {
              event.preventDefault()
              setActiveIndex((index) => Math.max(index - 1, 0))
            } else if (event.key === "Enter" && matches[activeIndex]) {
              event.preventDefault()
              choose(matches[activeIndex])
            } else if (event.key === "Escape") {
              updateQuery("")
            }
          }}
          className="h-11 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] py-2.5 pl-9 pr-10 text-sm text-[color:var(--text)] outline-none placeholder:text-[color:var(--text-40)] focus:border-[#4f8ef7]"
        />
        <AnimatePresence>
          {query.length > 0 ? (
            <motion.button
              key="clear"
              type="button"
              aria-label="Clear search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => updateQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--text-40)] hover:text-[color:var(--text)]"
            >
              <X className="h-4 w-4" />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={listId}
            role="listbox"
            aria-label={label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18 }}
            className={cn("mt-2", listClassName)}
          >
            {nothingFound ? (
              <div className="px-1 py-2">{empty ? empty(query.trim()) : (
                <p className="text-sm text-[color:var(--text-40)]">No matches.</p>
              )}</div>
            ) : (
              <ul className={cn("min-h-0 overflow-y-auto", alwaysOpen ? "flex-1" : "max-h-64")}>
                {matches.map((action, index) => (
                  <li key={action.id}>
                    <button
                      id={`${listId}-${action.id}`}
                      type="button"
                      role="option"
                      aria-selected={isFocused && index === activeIndex}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(action)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm text-[color:var(--text)] hover:bg-[#4f8ef7]/10",
                        isFocused && index === activeIndex && "bg-[#4f8ef7]/10",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {action.icon ? <span className="text-[color:var(--text-40)]">{action.icon}</span> : null}
                        <span className="truncate font-medium">{action.label}</span>
                        {action.description ? (
                          <span className="truncate text-xs text-[color:var(--text-40)]">{action.description}</span>
                        ) : null}
                      </span>
                      {action.short || action.end ? (
                        <span className="flex shrink-0 items-center gap-2 text-xs text-[color:var(--text-40)]">
                          {action.short ? <span>{action.short}</span> : null}
                          {action.end ? <span>{action.end}</span> : null}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
