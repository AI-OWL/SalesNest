export type { LegalDocument, LegalSection } from './types'
export { TERMS_OF_SERVICE } from './termsOfService'
export { PRIVACY_POLICY } from './privacyPolicy'

export const LEGAL_DOCUMENTS = {
  terms: () => import('./termsOfService').then((m) => m.TERMS_OF_SERVICE),
  privacy: () => import('./privacyPolicy').then((m) => m.PRIVACY_POLICY),
} as const
