'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { PRIVACY_POLICY } from '@/content/legal'
import { LegalDocumentModal } from '@/components/legal/LegalDocumentModal'
import {
  COOKIE_CATEGORY_COPY,
  type CookieCategory,
} from '@/lib/cookies/consent'
import { useCookieConsentStore } from '@/store/cookieConsentStore'
import { cn } from '@/lib/utils'

const CATEGORIES: CookieCategory[] = ['essential', 'analytics', 'marketing']

function CookieToggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        checked ? 'bg-[#2563eb]' : 'bg-[#d1d5db]',
      )}
    >
      <span
        className={cn(
          'inline-block size-4 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

export function CookieConsentBanner() {
  const acceptAll = useCookieConsentStore((s) => s.acceptAll)
  const rejectAll = useCookieConsentStore((s) => s.rejectAll)
  const savePreferences = useCookieConsentStore((s) => s.savePreferences)
  const customizeOpen = useCookieConsentStore((s) => s.customizeOpen)
  const openCustomize = useCookieConsentStore((s) => s.openCustomize)
  const closeCustomize = useCookieConsentStore((s) => s.closeCustomize)

  const [analytics, setAnalytics] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [privacyOpen, setPrivacyOpen] = useState(false)

  return (
    <>
      <motion.div
        role="dialog"
        aria-labelledby="cookie-consent-title"
        aria-describedby="cookie-consent-description"
        aria-modal="false"
        initial={{ opacity: 0, x: -10, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        exit={{ opacity: 0, x: -8, y: 10, scale: 0.98 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          'pointer-events-auto fixed bottom-4 left-4 z-[120] w-[min(calc(100vw-2rem),20rem)] sm:bottom-5 sm:left-5',
          customizeOpen ? 'sm:w-[min(calc(100vw-2.5rem),24rem)]' : 'sm:w-[min(calc(100vw-2.5rem),22rem)]',
        )}
      >
        <div
          className={cn(
            'overflow-hidden rounded-lg border border-[#e5e7eb] bg-white shadow-[0_12px_36px_rgba(15,23,42,0.16)]',
            customizeOpen && 'max-h-[min(70dvh,28rem)] overflow-y-auto',
          )}
        >
          <div className="px-3.5 pb-3 pt-3.5 sm:px-4 sm:pt-4">
            <AnimatePresence mode="wait" initial={false}>
              {!customizeOpen ? (
                <motion.div
                  key="intro"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <h2
                    id="cookie-consent-title"
                    className="text-[13px] font-bold tracking-[-0.01em] text-[#1f2937] sm:text-sm"
                  >
                    We value your privacy
                  </h2>
                  <p
                    id="cookie-consent-description"
                    className="mt-1.5 text-[11px] leading-relaxed text-[#6b7280] sm:text-xs"
                  >
                    This site uses cookies to improve your browsing experience, analyze site traffic, and
                    show personalized content.{' '}
                    <button
                      type="button"
                      onClick={() => setPrivacyOpen(true)}
                      className="font-medium text-[#2563eb] underline-offset-2 hover:underline"
                    >
                      Privacy Policy
                    </button>
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="customize"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <h2 className="text-[13px] font-bold tracking-[-0.01em] text-[#1f2937] sm:text-sm">
                    Customize cookies
                  </h2>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#6b7280] sm:text-xs">
                    Choose which optional cookies we can use. Essential cookies stay on so the site works.
                  </p>
                  <ul className="mt-3 space-y-2">
                    {CATEGORIES.map((key) => {
                      const copy = COOKIE_CATEGORY_COPY[key]
                      const checked =
                        key === 'essential' ? true : key === 'analytics' ? analytics : marketing
                      const onChange =
                        key === 'analytics'
                          ? setAnalytics
                          : key === 'marketing'
                            ? setMarketing
                            : () => {}

                      return (
                        <li
                          key={key}
                          className="flex items-start justify-between gap-2 rounded-md border border-[#e5e7eb] px-2.5 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1f2937]">
                              {copy.title}
                              {copy.required ? (
                                <span className="ml-1 text-[10px] font-medium text-[#6b7280]">Required</span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 text-[10px] leading-relaxed text-[#6b7280]">{copy.description}</p>
                          </div>
                          <CookieToggle
                            checked={checked}
                            disabled={copy.required}
                            onChange={onChange}
                            label={`${copy.title} cookies`}
                          />
                        </li>
                      )
                    })}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="border-t border-[#e5e7eb] px-3 py-3 sm:px-3.5">
            {!customizeOpen ? (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={acceptAll}
                  className="rounded-md bg-[#111827] px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#1f2937] sm:text-xs"
                >
                  Accept All
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={rejectAll}
                    className="rounded-md border border-[#d1d5db] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#374151] transition-colors hover:bg-[#f9fafb] sm:text-xs"
                  >
                    Reject All
                  </button>
                  <button
                    type="button"
                    onClick={openCustomize}
                    className="rounded-md border border-[#2563eb] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#1f2937] transition-colors hover:bg-[#eff6ff] sm:text-xs"
                  >
                    Customize
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => savePreferences({ analytics, marketing })}
                  className="rounded-md bg-[#111827] px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#1f2937] sm:text-xs"
                >
                  Save preferences
                </button>
                <button
                  type="button"
                  onClick={closeCustomize}
                  className="rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-[11px] font-semibold text-[#374151] transition-colors hover:bg-[#f9fafb] sm:text-xs"
                >
                  Back
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      <LegalDocumentModal
        document={PRIVACY_POLICY}
        open={privacyOpen}
        onOpenChange={setPrivacyOpen}
        variant="default"
      />
    </>
  )
}
