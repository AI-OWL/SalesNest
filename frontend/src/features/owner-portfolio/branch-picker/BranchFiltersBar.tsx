'use client'

import { Fragment, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Building2,
  Check,
  CircleCheck,
  CircleDot,
  Eye,
  HeartPulse,
  ListFilter,
  MapPin,
  Tag,
  X,
} from 'lucide-react'
import { AnimateChangeInHeight } from '@/components/ui/animate-change-in-height'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import {
  BAND_SECTION_ORDER,
  ONBOARDING_ORDER,
  bandLabel,
  onboardingLabel,
  type OnboardingStage,
  type PriorityBand,
} from './priority'
import {
  EMPTY_FILTERS,
  countActiveBranchFilters,
  type BranchFilters,
} from './BranchFilterRail'

export type BranchFilterType = 'status' | 'onboarding' | 'brand' | 'region' | 'city'

type FilterOperator = 'is' | 'is any of'

type ActiveFilter = {
  type: BranchFilterType
  operator: FilterOperator
  values: string[]
}

const FILTER_TYPE_META: Record<
  BranchFilterType,
  { label: string; icon: typeof ListFilter }
> = {
  status: { label: 'Status', icon: HeartPulse },
  onboarding: { label: 'Onboarding', icon: Tag },
  brand: { label: 'Brand', icon: Building2 },
  region: { label: 'State', icon: MapPin },
  city: { label: 'City', icon: MapPin },
}

/** Shared chip segment chrome — matches Branches search / sort height & tokens. */
const CHIP_SEG = cn(
  'inline-flex h-9 items-center gap-1.5 px-2.5 text-[13px] font-medium tracking-[-0.01em]',
  'bg-[color:var(--s3)] text-[color:var(--t1)]',
  'transition-colors hover:bg-[color:var(--s4)]',
)

const POPOVER_SHELL = cn(
  'w-[min(calc(100vw-2rem),15.5rem)] gap-0 overflow-hidden p-0 ring-0',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]',
  'text-[color:var(--t1)] shadow-[0_12px_40px_color-mix(in_oklab,var(--t1)_12%,transparent)]',
)

function bandIcon(band: PriorityBand) {
  switch (band) {
    case 'critical':
      return <AlertTriangle className="size-3.5 text-[color:var(--r)]" aria-hidden />
    case 'watch':
      return <Eye className="size-3.5 text-[color:var(--a)]" aria-hidden />
    case 'new':
      return <CircleDot className="size-3.5 text-[color:var(--blue)]" aria-hidden />
    case 'healthy':
      return <CircleCheck className="size-3.5 text-[color:var(--g)]" aria-hidden />
  }
}

function TypeIcon({ type }: { type: BranchFilterType }) {
  const Icon = FILTER_TYPE_META[type].icon
  return <Icon className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
}

function ValueIcon({ type, value }: { type: BranchFilterType; value: string }) {
  if (type === 'status') return bandIcon(value as PriorityBand)
  if (type === 'brand') {
    return (
      <span
        className="size-2.5 shrink-0 rounded-full bg-[color:var(--blue)]"
        aria-hidden
      />
    )
  }
  if (type === 'region' || type === 'city') {
    return <MapPin className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
  }
  return <Tag className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
}

function valueLabel(type: BranchFilterType, value: string) {
  if (type === 'status') return bandLabel(value as PriorityBand)
  if (type === 'onboarding') return onboardingLabel(value as OnboardingStage)
  return value
}

function filtersToActive(filters: BranchFilters): ActiveFilter[] {
  const rows: ActiveFilter[] = []
  if (filters.bands.length) {
    rows.push({
      type: 'status',
      operator: filters.bands.length > 1 ? 'is any of' : 'is',
      values: [...filters.bands],
    })
  }
  if (filters.onboarding.length) {
    rows.push({
      type: 'onboarding',
      operator: filters.onboarding.length > 1 ? 'is any of' : 'is',
      values: [...filters.onboarding],
    })
  }
  if (filters.brands.length) {
    rows.push({
      type: 'brand',
      operator: filters.brands.length > 1 ? 'is any of' : 'is',
      values: [...filters.brands],
    })
  }
  if (filters.regions.length) {
    rows.push({
      type: 'region',
      operator: filters.regions.length > 1 ? 'is any of' : 'is',
      values: [...filters.regions],
    })
  }
  if (filters.cities.length) {
    rows.push({
      type: 'city',
      operator: filters.cities.length > 1 ? 'is any of' : 'is',
      values: [...filters.cities],
    })
  }
  return rows
}

function applyActive(rows: ActiveFilter[]): BranchFilters {
  const next: BranchFilters = { ...EMPTY_FILTERS }
  for (const row of rows) {
    if (row.type === 'status') next.bands = row.values as PriorityBand[]
    if (row.type === 'onboarding') next.onboarding = row.values as OnboardingStage[]
    if (row.type === 'brand') next.brands = row.values
    if (row.type === 'region') next.regions = row.values
    if (row.type === 'city') next.cities = row.values
  }
  if (next.regions.length === 0) next.cities = []
  return next
}

function operatorsFor(values: string[]): FilterOperator[] {
  return values.length > 1 ? ['is any of', 'is'] : ['is', 'is any of']
}

function FilterOperatorDropdown({
  operator,
  values,
  onChange,
}: {
  operator: FilterOperator
  values: string[]
  onChange: (op: FilterOperator) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(CHIP_SEG, 'text-[color:var(--t2)] outline-none')}
      >
        {operator}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="min-w-fit w-fit border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]"
      >
        {operatorsFor(values).map((op) => (
          <DropdownMenuItem
            key={op}
            onClick={() => onChange(op)}
            className="text-[13px] font-medium"
          >
            {op}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function FilterValueCombobox({
  type,
  values,
  options,
  emptyHint,
  onChange,
}: {
  type: BranchFilterType
  values: string[]
  options: { value: string; label: string }[]
  emptyHint?: string
  onChange: (next: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [commandInput, setCommandInput] = useState('')
  const commandInputRef = useRef<HTMLInputElement>(null)
  const selected = options.filter((o) => values.includes(o.value))
  const unselected = options.filter((o) => !values.includes(o.value))

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setTimeout(() => setCommandInput(''), 200)
      }}
    >
      <PopoverTrigger className={cn(CHIP_SEG, 'outline-none')}>
        <div className="flex items-center gap-1.5">
          <div className="flex flex-row items-center -space-x-1.5">
            <AnimatePresence mode="popLayout">
              {values.slice(0, 3).map((value) => (
                <motion.div
                  key={value}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  <ValueIcon type={type} value={value} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <span className="max-w-[9rem] truncate">
            {values.length === 1
              ? valueLabel(type, values[0]!)
              : `${values.length} selected`}
          </span>
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" className={POPOVER_SHELL}>
        <AnimateChangeInHeight>
          <Command className="bg-transparent">
            <CommandInput
              placeholder={FILTER_TYPE_META[type].label}
              className="h-10 text-[13px]"
              value={commandInput}
              onValueChange={setCommandInput}
              ref={commandInputRef}
            />
            <CommandList>
              <CommandEmpty className="py-5 text-[13px] text-[color:var(--t2)]">
                {emptyHint ?? 'No results found.'}
              </CommandEmpty>
              {selected.length > 0 ? (
                <CommandGroup>
                  {selected.map((opt) => (
                    <CommandItem
                      key={opt.value}
                      value={opt.label}
                      className="group flex items-center gap-2.5 text-[13px]"
                      onSelect={() => {
                        onChange(values.filter((v) => v !== opt.value))
                        setTimeout(() => setCommandInput(''), 160)
                        setOpen(false)
                      }}
                    >
                      <Checkbox checked />
                      <ValueIcon type={type} value={opt.value} />
                      <span className="font-medium text-[color:var(--t1)]">{opt.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {unselected.length > 0 ? (
                <>
                  {selected.length > 0 ? <CommandSeparator /> : null}
                  <CommandGroup>
                    {unselected.map((opt) => (
                      <CommandItem
                        key={opt.value}
                        value={opt.label}
                        className="group flex items-center gap-2.5 text-[13px]"
                        onSelect={() => {
                          onChange([...values, opt.value])
                          setTimeout(() => setCommandInput(''), 160)
                          setOpen(false)
                        }}
                      >
                        <Checkbox
                          checked={false}
                          className="opacity-0 group-data-[selected=true]:opacity-100"
                        />
                        <ValueIcon type={type} value={opt.value} />
                        <span className="font-medium text-[color:var(--t1)]">{opt.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              ) : null}
            </CommandList>
          </Command>
        </AnimateChangeInHeight>
      </PopoverContent>
    </Popover>
  )
}

export function BranchFiltersBar({
  filters,
  onChange,
  bandCounts,
  onboardingCounts,
  brandOptions,
  regionOptions,
  cityOptions,
  className,
}: {
  filters: BranchFilters
  onChange: (next: BranchFilters) => void
  bandCounts: Record<PriorityBand, number>
  onboardingCounts: Record<OnboardingStage, number>
  brandOptions: string[]
  regionOptions: string[]
  cityOptions: string[]
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [selectedView, setSelectedView] = useState<BranchFilterType | null>(null)
  const [commandInput, setCommandInput] = useState('')
  const commandInputRef = useRef<HTMLInputElement>(null)
  const filtersListId = useId()

  const active = useMemo(() => filtersToActive(filters), [filters])
  const activeCount = countActiveBranchFilters(filters)

  const optionMap = useMemo((): Record<
    BranchFilterType,
    { value: string; label: string }[]
  > => {
    return {
      status: BAND_SECTION_ORDER.map((band) => ({
        value: band,
        label: `${bandLabel(band)}${bandCounts[band] != null ? ` (${bandCounts[band]})` : ''}`,
      })),
      onboarding: ONBOARDING_ORDER.map((stage) => ({
        value: stage,
        label: `${onboardingLabel(stage)}${onboardingCounts[stage] != null ? ` (${onboardingCounts[stage]})` : ''}`,
      })),
      brand: brandOptions.map((b) => ({ value: b, label: b })),
      region: regionOptions.map((r) => ({ value: r, label: r })),
      city: cityOptions.map((c) => ({ value: c, label: c })),
    }
  }, [bandCounts, onboardingCounts, brandOptions, regionOptions, cityOptions])

  const filterTypeGroups: BranchFilterType[][] = [
    ['status', 'onboarding'],
    ['brand', 'region', 'city'],
  ]

  function setActive(rows: ActiveFilter[]) {
    onChange(applyActive(rows))
  }

  function updateRow(type: BranchFilterType, patch: Partial<ActiveFilter>) {
    const rows = filtersToActive(filters)
    const idx = rows.findIndex((r) => r.type === type)
    if (idx < 0) return
    const next = [...rows]
    const merged = { ...next[idx]!, ...patch }
    if (merged.values.length === 0) {
      next.splice(idx, 1)
    } else {
      merged.operator = merged.values.length > 1 ? 'is any of' : 'is'
      next[idx] = merged
    }
    setActive(next)
  }

  function addValue(type: BranchFilterType, value: string) {
    const rows = filtersToActive(filters)
    const existing = rows.find((r) => r.type === type)
    if (existing) {
      if (existing.values.includes(value)) return
      updateRow(type, { values: [...existing.values, value] })
      return
    }
    setActive([...rows, { type, operator: 'is', values: [value] }])
  }

  function removeType(type: BranchFilterType) {
    setActive(filtersToActive(filters).filter((r) => r.type !== type))
  }

  const valueOptionsFor = (type: BranchFilterType) => {
    if (type === 'status') {
      return BAND_SECTION_ORDER.map((band) => ({
        value: band,
        label: bandLabel(band),
      }))
    }
    if (type === 'onboarding') {
      return ONBOARDING_ORDER.map((stage) => ({
        value: stage,
        label: onboardingLabel(stage),
      }))
    }
    if (type === 'brand') return brandOptions.map((b) => ({ value: b, label: b }))
    if (type === 'region') return regionOptions.map((r) => ({ value: r, label: r }))
    return cityOptions.map((c) => ({ value: c, label: c }))
  }

  return (
    <div
      className={cn('flex flex-wrap items-center gap-2', className)}
      aria-label="Store filters"
    >
      {active.map((filter) => (
        <div
          key={filter.type}
          className="flex overflow-hidden rounded-[10px] border border-[color:var(--line2)]"
        >
          <div
            className={cn(
              CHIP_SEG,
              'rounded-none border-r border-[color:var(--line2)] font-semibold',
            )}
          >
            <TypeIcon type={filter.type} />
            {FILTER_TYPE_META[filter.type].label}
          </div>
          <div className="border-r border-[color:var(--line2)]">
            <FilterOperatorDropdown
              operator={filter.operator}
              values={filter.values}
              onChange={(operator) => updateRow(filter.type, { operator })}
            />
          </div>
          <div className="border-r border-[color:var(--line2)]">
            <FilterValueCombobox
              type={filter.type}
              values={filter.values}
              options={valueOptionsFor(filter.type)}
              emptyHint={
                filter.type === 'city' && filters.regions.length === 0
                  ? 'Select a state first.'
                  : undefined
              }
              onChange={(values) => updateRow(filter.type, { values })}
            />
          </div>
          <button
            type="button"
            onClick={() => removeType(filter.type)}
            className={cn(
              CHIP_SEG,
              'rounded-none px-2 text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
            aria-label={`Remove ${FILTER_TYPE_META[filter.type].label} filter`}
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ))}

      {activeCount > 0 ? (
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTERS)}
          className="h-9 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
        >
          Clear
        </button>
      ) : null}

      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) {
            setTimeout(() => {
              setSelectedView(null)
              setCommandInput('')
            }, 200)
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={filtersListId}
            className={cn(
              'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] px-4 text-[13px] font-semibold transition-colors',
              activeCount > 0
                ? 'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]'
                : 'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
              activeCount > 0 && 'px-3',
            )}
          >
            <ListFilter className="size-4 opacity-90" aria-hidden />
            {activeCount === 0 ? 'Filters' : null}
            {activeCount > 0 ? (
              <span className="rounded-[6px] bg-[color:var(--bt)] px-2 py-0.5 text-[12px] font-semibold tabular-nums text-[color:var(--blue)]">
                {activeCount}
              </span>
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={8}
          id={filtersListId}
          className={POPOVER_SHELL}
        >          <AnimateChangeInHeight>
            <Command className="bg-transparent">
              <CommandInput
                placeholder={
                  selectedView ? FILTER_TYPE_META[selectedView].label : 'Filter…'
                }
                className="h-10 text-[13px]"
                value={commandInput}
                onValueChange={setCommandInput}
                ref={commandInputRef}
              />
              <CommandList>
                <CommandEmpty className="py-5 text-[13px] text-[color:var(--t2)]">
                  {selectedView === 'city' && filters.regions.length === 0
                    ? 'Select a state first.'
                    : 'No results found.'}
                </CommandEmpty>
                {selectedView ? (
                  <CommandGroup>
                    {optionMap[selectedView].map((opt) => {
                      const already = filtersToActive(filters)
                        .find((r) => r.type === selectedView)
                        ?.values.includes(opt.value)
                      return (
                        <CommandItem
                          key={opt.value}
                          value={opt.label}
                          className="group flex items-center gap-2.5 text-[13px]"
                          onSelect={() => {
                            if (!already) addValue(selectedView, opt.value)
                            setTimeout(() => {
                              setSelectedView(null)
                              setCommandInput('')
                            }, 160)
                            setOpen(false)
                          }}
                        >
                          <ValueIcon type={selectedView} value={opt.value} />
                          <span className="font-medium text-[color:var(--t1)]">
                            {opt.label}
                          </span>
                          {already ? (
                            <Check className="ml-auto size-3.5 text-[color:var(--blue)]" />
                          ) : null}
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                ) : (
                  filterTypeGroups.map((group, index) => (
                    <Fragment key={index}>
                      <CommandGroup>
                        {group.map((type) => {
                          const meta = FILTER_TYPE_META[type]
                          const disabled =
                            (type === 'brand' && brandOptions.length === 0) ||
                            (type === 'region' && regionOptions.length === 0) ||
                            (type === 'city' &&
                              (filters.regions.length === 0 ||
                                cityOptions.length === 0))
                          return (
                            <CommandItem
                              key={type}
                              value={meta.label}
                              disabled={disabled}
                              className="group flex items-center gap-2.5 text-[13px]"
                              onSelect={() => {
                                setSelectedView(type)
                                setCommandInput('')
                                commandInputRef.current?.focus()
                              }}
                            >
                              <TypeIcon type={type} />
                              <span className="font-medium text-[color:var(--t1)]">
                                {meta.label}
                              </span>
                            </CommandItem>
                          )
                        })}
                      </CommandGroup>
                      {index < filterTypeGroups.length - 1 ? (
                        <CommandSeparator className="bg-[color:var(--line2)]" />
                      ) : null}
                    </Fragment>
                  ))
                )}
              </CommandList>
            </Command>
          </AnimateChangeInHeight>
        </PopoverContent>
      </Popover>
    </div>
  )
}
