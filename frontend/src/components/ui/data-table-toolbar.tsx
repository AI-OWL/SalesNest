'use client'

import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export const TABLE_05_PAGE_SIZES = [5, 10, 20] as const

export function table05PageSizeOptions(current: number) {
  const sizes = new Set<number>(TABLE_05_PAGE_SIZES)
  if (Number.isFinite(current) && current > 0) sizes.add(Math.floor(current))
  return [...sizes].sort((a, b) => a - b)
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
  const sizes = pageSizeOptions ?? table05PageSizeOptions(pageSize)

  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Show</span>
        <Select
          value={String(pageSize)}
          onValueChange={(value) => onPageSizeChange?.(Number(value))}
          disabled={!onPageSizeChange}
        >
          <SelectTrigger className="h-8 w-16" aria-label="Rows per page">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sizes.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">entries</span>
      </div>
      {onSearchChange ? (
        <Input
          className="h-8 w-full sm:w-64"
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          value={search}
        />
      ) : null}
    </div>
  )
}
