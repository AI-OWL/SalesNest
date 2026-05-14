import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

/**
 * Route-level loading for Company DNA — same shell rhythm as `/analytics` embedded loading.
 */
export default function CompanyDnaLoading() {
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'gap-6')}>
        <div className="border-b border-[color:var(--line2)] pb-6">
          <div className="h-3 w-28 animate-pulse rounded bg-[color:color-mix(in_oklab,var(--t1)_10%,var(--s3))]" />
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="h-9 w-64 max-w-full animate-pulse rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))]" />
              <div className="h-4 w-80 max-w-full animate-pulse rounded bg-[color:color-mix(in_oklab,var(--t1)_6%,var(--s3))]" />
            </div>
            <div className="flex gap-2">
              <div className="h-9 w-28 animate-pulse rounded-[8px] bg-[color:color-mix(in_oklab,var(--t1)_7%,var(--s3))]" />
              <div className="h-9 w-9 animate-pulse rounded-[8px] bg-[color:color-mix(in_oklab,var(--t1)_6%,var(--s3))]" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn(ENTERPRISE_SURFACE_PANEL, 'h-[118px] animate-pulse px-5 py-4')} />
          ))}
        </div>
        <RouteMorphLoading label="Loading Company DNA" variant="embedded" />
      </div>
    </div>
  )
}
