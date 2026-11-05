export type LegalLinkedParagraph = {
  before: string
  linkText: string
  href: string
  after: string
}

export type LegalSection = {
  title: string
  /** Short intro line under the section heading (optional). */
  lead?: string
  paragraphs?: string[]
  bullets?: string[]
  /** Paragraph with an inline external link (e.g. Google API Services policy). */
  linkedParagraph?: LegalLinkedParagraph
}

export type LegalDocument = {
  id: 'terms' | 'privacy'
  title: string
  /** One sentence shown under the title. */
  summary: string
  /** Scannable bullets shown at the top — "the short version". */
  highlights: string[]
  lastUpdated: string
  sections: LegalSection[]
  contactEmail: string
}
