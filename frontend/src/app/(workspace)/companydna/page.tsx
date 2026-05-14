import { Suspense } from 'react'
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome'
import { CompanyDnaPageClient } from '@/components/company-dna/CompanyDnaPageClient'
import { cn } from '@/lib/utils'

function CompanyDnaRouteFallback() {
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)} aria-busy="true" aria-label="Loading Company DNA">
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <div className="border-b border-[color:var(--line2)] pb-6">
          <div className="h-3 w-28 animate-pulse rounded bg-[color:color-mix(in_oklab,var(--t1)_10%,var(--s3))]" />
          <div className="mt-4 h-9 w-72 max-w-full animate-pulse rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))]" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn(ENTERPRISE_SURFACE_PANEL, 'h-[118px] animate-pulse px-5 py-4')} />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={cn(ENTERPRISE_SURFACE_PANEL, 'h-48 animate-pulse px-5 py-6 lg:col-span-7')} />
          <div className={cn(ENTERPRISE_SURFACE_PANEL, 'h-48 animate-pulse px-5 py-6 lg:col-span-5')} />
        </div>
        <div className={cn(ENTERPRISE_SURFACE_PANEL, 'h-52 animate-pulse px-5 py-6')} />
      </div>
    </div>
  )
}

export default function CompanyDnaPage() {
  return (
    <Suspense fallback={<CompanyDnaRouteFallback />}>
      <CompanyDnaPageClient />
    </Suspense>
  )
}
