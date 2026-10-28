'use client'

import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'

export const TABLE_05_PAGE_SIZES = [5, 10, 20] as const

export function table05PageSizeOptions(current: number) {
  const sizes = new Set<number>(TABLE_05_PAGE_SIZES)
  if (Number.isFinite(current) && current > 0) sizes.add(Math.floor(current))
  return [...sizes].sort((a, b) => a - b)
}

/** Compact “Show N entries” control for filter rows / table chrome. */
export function DataTablePageSizeSelect({
  pageSize,
  onPageSizeChange,
  pageSizeOptions,
  className,
}: {
  pageSize: number
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  className?: string
}) {
  const sizes = pageSizeOptions ?? table05PageSizeOptions(pageSize)

  return (
    <div className={cn('flex shrink-0 items-center gap-2', className)}>
      <span className="text-sn-sm text-[color:var(--t2)]">Show</span>
      <Select
        value={String(pageSize)}
        onValueChange={(value) => onPageSizeChange?.(Number(value))}
        disabled={!onPageSizeChange}
      >
        <SelectTrigger className={cn(APP_FILTER_SELECT_TRIGGER, 'w-[4.5rem]')} aria-label="Rows per page">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className={APP_FILTER_SELECT_CONTENT}>
          {sizes.map((size) => (
            <SelectItem key={size} value={String(size)} className={APP_FILTER_SELECT_ITEM}>
              {size}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-sn-sm text-[color:var(--t2)]">entries</span>
    </div>
  )
}

export function DataTableToolbar({
  pageSize,
  onPageSizeChange,
  pageSizeOptions,
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  className,
}: {
  pageSize: number
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  search?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <DataTablePageSizeSelect
        pageSize={pageSize}
        onPageSizeChange={onPageSizeChange}
        pageSizeOptions={pageSizeOptions}
      />
      {onSearchChange ? (
        <Input
          className="h-9 w-full border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] sm:w-64"
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          value={search}
        />
      ) : null}
    </div>
  )
}
