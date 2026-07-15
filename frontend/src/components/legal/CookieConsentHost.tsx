'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { AnimatePresence } from 'framer-motion'
import { isConsentCurrent, shouldShowCookieConsentOnPath } from '@/lib/cookies/consent'
import { useCookieConsentStore } from '@/store/cookieConsentStore'
import { CookieConsentBanner } from '@/components/legal/CookieConsentBanner'

/**
 * First-visit cookie banner for marketing and auth surfaces.
 * Lazy-mounted from Providers — no UI until consent is pending on an eligible route.
 */
export function CookieConsentHost() {
  const pathname = usePathname() ?? ''
  const status = useCookieConsentStore((s) => s.status)
  const preferences = useCookieConsentStore((s) => s.preferences)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const pending =
    status !== 'decided' || !isConsentCurrent(preferences)
  const visible = mounted && shouldShowCookieConsentOnPath(pathname) && pending

  return (
    <AnimatePresence>
      {visible ? <CookieConsentBanner key="cookie-consent-banner" /> : null}
    </AnimatePresence>
  )
}
