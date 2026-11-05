import Link from 'next/link'
import { Nav } from '@/components/nav/Nav'
import { ObsidianMarketingChrome } from '@/components/cosmos/ObsidianMarketingChrome'
import { LegalDocumentContent } from '@/components/legal/LegalDocumentContent'
import { PublicLegalFooter } from '@/components/legal/PublicLegalFooter'
import type { LegalDocument } from '@/content/legal/types'

type LegalDocumentPageProps = {
  document: LegalDocument
}

export function LegalDocumentPage({ document }: LegalDocumentPageProps) {
  return (
    <div className="obsidian-cosmos flex min-h-screen flex-col scroll-smooth">
      <ObsidianMarketingChrome />
      <Nav />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10 sm:py-14">
        <div className="mb-8 space-y-2">
          <Link
            href="/"
            className="text-sm font-medium text-[color:var(--brand)] underline-offset-2 hover:underline"
          >
            ← Back to home
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight text-[color:var(--text)]">{document.title}</h1>
          <p className="text-sm text-[color:var(--text-40)]">Effective {document.lastUpdated}</p>
        </div>
        <LegalDocumentContent document={document} variant="page" />
      </main>
      <PublicLegalFooter />
    </div>
  )
}
