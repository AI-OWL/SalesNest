import { Suspense } from 'react'
import { CompanyDnaPageClient } from '@/components/company-dna/CompanyDnaPageClient'

function CompanyDnaRouteFallback() {
  return (
    <div
      className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
      aria-busy="true"
      aria-label="Loading Company DNA"
    >
      <div className="mx-auto w-full max-w-[1400px] space-y-6 px-6 pb-8 pt-6 sm:px-8 sm:pt-8">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s2))]" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
          <div className="h-48 animate-pulse rounded-xl bg-[color:color-mix(in_oklab,var(--t1)_6%,var(--s2))] lg:col-span-7" />
          <div className="h-48 animate-pulse rounded-xl bg-[color:color-mix(in_oklab,var(--t1)_5%,var(--s2))] lg:col-span-5" />
        </div>
        <div className="h-52 animate-pulse rounded-2xl bg-[color:color-mix(in_oklab,var(--t1)_5%,var(--s2))]" />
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
