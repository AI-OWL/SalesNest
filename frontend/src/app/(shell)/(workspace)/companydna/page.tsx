import { Suspense } from 'react'
import { CompanyDnaEmbeddedLoading } from '@/components/company-dna/CompanyDnaEmbeddedLoading'
import { CompanyDnaOwnerGate } from '@/components/company-dna/CompanyDnaOwnerGate'

export default function CompanyDnaPage() {
  return (
    <Suspense fallback={<CompanyDnaEmbeddedLoading />}>
      <CompanyDnaOwnerGate />
    </Suspense>
  )
}
