/** Bump when cookie categories or copy change — prompts users who saved an older version. */
export const COOKIE_CONSENT_POLICY_VERSION = 1

export const COOKIE_CONSENT_STORAGE_KEY = 'sn.cookieConsent'

export type CookieCategory = 'essential' | 'analytics' | 'marketing'

export type CookieConsentPreferences = {
  essential: true
  analytics: boolean
  marketing: boolean
  version: number
  decidedAt: string
}

export type CookieConsentRecord = {
  status: 'pending' | 'decided'
  preferences: CookieConsentPreferences | null
}

export const DEFAULT_COOKIE_PREFERENCES: CookieConsentPreferences = {
  essential: true,
  analytics: false,
  marketing: false,
  version: COOKIE_CONSENT_POLICY_VERSION,
  decidedAt: '',
}

export const ACCEPT_ALL_COOKIE_PREFERENCES = (): CookieConsentPreferences => ({
  essential: true,
  analytics: true,
  marketing: true,
  version: COOKIE_CONSENT_POLICY_VERSION,
  decidedAt: new Date().toISOString(),
})

export const REJECT_ALL_COOKIE_PREFERENCES = (): CookieConsentPreferences => ({
  essential: true,
  analytics: false,
  marketing: false,
  version: COOKIE_CONSENT_POLICY_VERSION,
  decidedAt: new Date().toISOString(),
})

export function isConsentCurrent(preferences: CookieConsentPreferences | null): boolean {
  return Boolean(preferences && preferences.version === COOKIE_CONSENT_POLICY_VERSION)
}

/** Marketing + landing surfaces where a first-visit banner is appropriate. */
export function shouldShowCookieConsentOnPath(pathname: string): boolean {
  if (!pathname) return false
  if (pathname === '/') return true
  if (pathname.startsWith('/lp')) return true
  if (pathname.startsWith('/auth')) return true
  return false
}

export const COOKIE_CATEGORY_COPY: Record<
  CookieCategory,
  { title: string; description: string; required?: boolean }
> = {
  essential: {
    title: 'Essential',
    description: 'Required to sign you in, keep your session secure, and remember basic preferences.',
    required: true,
  },
  analytics: {
    title: 'Analytics',
    description: 'Helps us understand how the site is used so we can improve performance and content.',
  },
  marketing: {
    title: 'Marketing',
    description: 'Used to measure campaigns and show more relevant outreach after you leave the site.',
  },
}

export const COOKIE_CONSENT_EVENT = 'sn:cookie-consent-changed'

export function dispatchCookieConsentChanged(preferences: CookieConsentPreferences): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(COOKIE_CONSENT_EVENT, { detail: preferences }),
  )
}
