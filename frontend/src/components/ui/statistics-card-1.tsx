'use client'

import type { ElementType } from 'react'
import {
  ArrowDown,
  ArrowUp,
  MoreHorizontal,
  Pin,
  Settings,
  Share2,
  Trash,
  TriangleAlert,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge-2'
import { Button } from '@/components/ui/button-1'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export interface StatisticCardProps {
  title: string
  value: string
  lastMonthValue?: string
  delta?: number | null
  icon?: ElementType
  tone?: 'teal' | 'amber' | 'blue' | 'emerald'
  suffix?: string
  className?: string
}

export function StatisticsCard1({
  title,
  value,
  lastMonthValue,
  delta,
  suffix,
  className,
}: StatisticCardProps) {
  const isPositive = (delta ?? 0) >= 0

  return (
    <Card
      className={cn(
        'relative overflow-hidden rounded-2xl border border-[#3a455b] bg-[#111827] shadow-[0_6px_18px_rgba(0,0,0,0.25)]',
        className,
      )}
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 p-4 pb-2">
        <CardTitle className="text-xl font-medium tracking-tight text-slate-200">{title}</CardTitle>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={`${title} actions`}
              variant="dim"
              size="sm"
              mode="icon"
              className="h-8 w-8 rounded-md text-slate-500 hover:bg-white/5 hover:text-slate-200"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="bottom">
            <DropdownMenuItem><Settings className="mr-2 h-4 w-4" />Settings</DropdownMenuItem>
            <DropdownMenuItem><TriangleAlert className="mr-2 h-4 w-4" />Add Alert</DropdownMenuItem>
            <DropdownMenuItem><Pin className="mr-2 h-4 w-4" />Pin to Dashboard</DropdownMenuItem>
            <DropdownMenuItem><Share2 className="mr-2 h-4 w-4" />Share</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-300 focus:text-red-200">
              <Trash className="mr-2 h-4 w-4" />
              Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent className="space-y-2.5 p-4 pt-2">
        <div className="flex items-center gap-2.5">
          <span className="text-[40px] font-semibold leading-none tracking-tight text-white">
            {value}
            {suffix ? <span className="ml-0.5 text-lg text-slate-300">{suffix}</span> : null}
          </span>
          {typeof delta === 'number' ? (
            <Badge variant={isPositive ? 'success' : 'destructive'} appearance="light">
              {isPositive ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
              {Math.abs(delta).toFixed(1)}%
            </Badge>
          ) : null}
        </div>
        <div className="mt-2 border-t border-[#2f3a4d] pt-2.5 text-sm text-slate-400">
          Vs last month:{' '}
          <span className="font-semibold text-white">{lastMonthValue ?? '—'}</span>
        </div>
      </CardContent>
    </Card>
  )
}

// prompt-compatible export name
export const Component = StatisticsCard1
