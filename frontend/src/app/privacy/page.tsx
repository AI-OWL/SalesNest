import type { Metadata } from 'next'
import { LegalDocumentPage } from '@/components/legal/LegalDocumentPage'
import { PRIVACY_POLICY } from '@/content/legal'

export const metadata: Metadata = {
  title: 'Privacy Policy | SalesNest LLC',
  description: PRIVACY_POLICY.summary,
  alternates: { canonical: '/privacy' },
}

export default function PrivacyPolicyPage() {
  return <LegalDocumentPage document={PRIVACY_POLICY} />
}
