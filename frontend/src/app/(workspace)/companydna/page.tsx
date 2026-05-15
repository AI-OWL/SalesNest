import { Suspense } from 'react'
import { CompanyDnaEmbeddedLoading } from '@/components/company-dna/CompanyDnaEmbeddedLoading'
import { CompanyDnaPageClient } from '@/components/company-dna/CompanyDnaPageClient'

export default function CompanyDnaPage() {
  return (
    <Suspense fallback={<CompanyDnaEmbeddedLoading />}>
      <CompanyDnaPageClient />
    </Suspense>
  )
}
