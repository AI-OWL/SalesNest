'use client'

import { SnLoadingBar } from '@/components/ui/SalesNestSkeleton'
import { SkRect, SkText } from '@/components/ui/SalesNestSkeleton'
import {
  HATCH_ADMIN_CANVAS_CLASS,
  HATCH_COMMAND_LIGHT_PANEL_CLASS,
  HATCH_METRIC_KPI_TILE_CLASS,
} from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'

function MetricTileSkeleton() {
  return (
    <div className={cn(HATCH_METRIC_KPI_TILE_CLASS, 'min-h-[148px]')}>
      <SkRect width={40} height={40} borderRadius={10} />
      <SkText width={96} height={10} borderRadius={4} className="mt-4" />
      <SkText width={56} height={28} borderRadius={6} className="mt-2" />
      <SkText width="100%" height={12} borderRadius={4} className="mt-2" />
      <SkText width={140} height={10} borderRadius={4} className="mt-3" />
    </div>
  )
}

function CrmCardSkeleton() {
  return (
    <div className={cn(HATCH_COMMAND_LIGHT_PANEL_CLASS, 'space-y-4 !p-6 !shadow-sm')}>
      <div className="flex gap-3">
        <SkRect width={40} height={40} borderRadius={999} />
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <SkText width={140} height={16} borderRadius={5} />
          <SkText width={96} height={22} borderRadius={999} />
        </div>
      </div>
      <SkText width="100%" height={12} borderRadius={4} />
      <SkText width="88%" height={12} borderRadius={4} />
      <div className="grid grid-cols-2 gap-3 border-y border-border/40 py-3">
        <div>
          <SkText width={64} height={9} borderRadius={3} className="mb-2" />
          <SkText width={48} height={14} borderRadius={4} />
        </div>
        <div>
          <SkText width={72} height={9} borderRadius={3} className="mb-2" />
          <SkText width={32} height={14} borderRadius={4} />
        </div>
      </div>
      <div className="space-y-2">
        <SkText width="100%" height={10} borderRadius={4} />
        <SkText width="92%" height={10} borderRadius={4} />
        <SkText width="80%" height={10} borderRadius={4} />
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <SkRect width={132} height={40} borderRadius={10} />
        <SkRect width={100} height={40} borderRadius={10} />
        <SkRect width={42} height={40} borderRadius={10} />
      </div>
    </div>
  )
}

export type IntegrationsLoadingSkeletonProps = {
  /** When true, omits top sweep bar and outer canvas , use inside Integrations page shell. */
  embedded?: boolean
}

/**
 * Route-level and in-page loading: mirrors Command Center metric strip + CRM grid so the shell does not “pop”.
 */
export function IntegrationsLoadingSkeleton({ embedded = false }: IntegrationsLoadingSkeletonProps) {
  const body = (
    <div
      className={cn(
        'mx-auto w-full max-w-[1200px] space-y-8 px-6 py-2 pb-10 sm:px-8',
        embedded ? 'flex-1' : 'py-8 sm:py-10',
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading integrations"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/40 pb-6">
        <div className="flex items-center gap-3">
          <SkRect width={40} height={40} borderRadius={10} />
          <SkText width={120} height={22} borderRadius={8} />
        </div>
        <div className="flex flex-wrap gap-2">
          <SkRect width={112} height={36} borderRadius={10} />
          <SkRect width={128} height={36} borderRadius={10} />
        </div>
      </div>

      <div className="max-w-2xl space-y-3">
        <SkText width={140} height={10} borderRadius={4} />
        <SkText width="min(100%, 340px)" height={34} borderRadius={8} />
        <SkText width="100%" height={14} borderRadius={4} />
        <SkText width="82%" height={14} borderRadius={4} />
      </div>

      <div className={cn(HATCH_COMMAND_LIGHT_PANEL_CLASS, '!p-5 !shadow-sm')}>
        <SkText width="55%" height={14} borderRadius={5} />
        <SkText width="35%" height={11} borderRadius={4} className="mt-3" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <MetricTileSkeleton key={i} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <CrmCardSkeleton key={i} />
        ))}
      </div>
    </div>
  )

  if (embedded) {
    return body
  }

  return (
    <>
      <SnLoadingBar />
      <div className={cn(HATCH_ADMIN_CANVAS_CLASS, 'relative flex min-h-[60vh] flex-col')}>{body}</div>
    </>
  )
}
