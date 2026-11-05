import type { Metadata } from 'next'
import { LegalDocumentPage } from '@/components/legal/LegalDocumentPage'
import { TERMS_OF_SERVICE } from '@/content/legal'

export const metadata: Metadata = {
  title: 'Terms of Service | SalesNest LLC',
  description: TERMS_OF_SERVICE.summary,
  alternates: { canonical: '/terms' },
}

export default function TermsOfServicePage() {
  return <LegalDocumentPage document={TERMS_OF_SERVICE} />
}
