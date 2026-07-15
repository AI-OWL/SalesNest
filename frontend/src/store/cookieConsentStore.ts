import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  ACCEPT_ALL_COOKIE_PREFERENCES,
  COOKIE_CONSENT_POLICY_VERSION,
  COOKIE_CONSENT_STORAGE_KEY,
  DEFAULT_COOKIE_PREFERENCES,
  dispatchCookieConsentChanged,
  isConsentCurrent,
  REJECT_ALL_COOKIE_PREFERENCES,
  type CookieConsentPreferences,
  type CookieConsentRecord,
} from '@/lib/cookies/consent'

type CookieConsentState = CookieConsentRecord & {
  customizeOpen: boolean
  acceptAll: () => void
  rejectAll: () => void
  savePreferences: (prefs: Pick<CookieConsentPreferences, 'analytics' | 'marketing'>) => void
  openCustomize: () => void
  closeCustomize: () => void
}

function commitPreferences(preferences: CookieConsentPreferences): Partial<CookieConsentState> {
  dispatchCookieConsentChanged(preferences)
  return {
    status: 'decided',
    preferences,
    customizeOpen: false,
  }
}

export const useCookieConsentStore = create<CookieConsentState>()(
  persist(
    (set) => ({
      status: 'pending',
      preferences: null,
      customizeOpen: false,

      acceptAll: () => {
        set(commitPreferences(ACCEPT_ALL_COOKIE_PREFERENCES()))
      },

      rejectAll: () => {
        set(commitPreferences(REJECT_ALL_COOKIE_PREFERENCES()))
      },

      savePreferences: (prefs) => {
        set(
          commitPreferences({
            ...DEFAULT_COOKIE_PREFERENCES,
            analytics: prefs.analytics,
            marketing: prefs.marketing,
            version: COOKIE_CONSENT_POLICY_VERSION,
            decidedAt: new Date().toISOString(),
          }),
        )
      },

      openCustomize: () => set({ customizeOpen: true }),
      closeCustomize: () => set({ customizeOpen: false }),
    }),
    {
      name: COOKIE_CONSENT_STORAGE_KEY,
      partialize: (state) => ({
        status: state.status,
        preferences: state.preferences,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return
        if (state.status === 'decided' && !isConsentCurrent(state.preferences)) {
          state.status = 'pending'
          state.preferences = null
        }
      },
    },
  ),
)
