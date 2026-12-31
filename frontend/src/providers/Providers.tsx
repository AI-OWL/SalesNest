'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { ReactNode, useEffect, useLayoutEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { AppearanceRootSync } from '@/components/providers/AppearanceRootSync'
import { SALESNEST_THEME_STORAGE_KEY } from '@/lib/theme/salesnestThemeStorageKey'
import { isMarketingLightPath } from '@/lib/theme/marketingLightPath'
import { WebVitalsReporter } from '@/components/perf/WebVitalsReporter'
import { registerTrainingDashboardQueryClient } from '@/features/training/dashboardQuery'
import { defaultQueryClientOptions } from '@/lib/reactQuery/queryDefaults'
import { AuthLoginSplashHost } from '@/components/ui/auth-login-splash'
import { QueryFetchTopLoader } from '@/components/layout/QueryFetchTopLoader'
import { resetLoginSplash } from '@/store/loginSplashStore'
import { useRepHomeEnrollmentsSync } from '@/features/home/useRepHomeEnrollmentsSync'

/** Keep rep-home progress/enrollment caches in sync when modules complete off-home. */
function RepHomeQuerySync() {
  useRepHomeEnrollmentsSync()
  return null
}

/** Lazy-load so the root layout client chunk stays small (avoids dev ChunkLoadError timeouts on huge bundles). */
const CommandPalette = dynamic(
  () => import('@/components/command/CommandPalette').then((m) => ({ default: m.CommandPalette })),
  { ssr: false },
)

const NotificationPopupHost = dynamic(
  () =>
    import('@/components/notifications/NotificationPopupHost').then((m) => ({
      default: m.NotificationPopupHost,
    })),
  { ssr: false },
)

const CookieConsentHost = dynamic(
  () =>
    import('@/components/legal/CookieConsentHost').then((m) => ({
      default: m.CookieConsentHost,
    })),
  { ssr: false },
)

export function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const marketingLight = isMarketingLightPath(pathname)
  // Candidate assessments stay apart from workspace chrome.
  const sandbox = Boolean(pathname?.startsWith('/assess/'))
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: defaultQueryClientOptions,
      })
  )

  useLayoutEffect(() => {
    registerTrainingDashboardQueryClient(queryClient)
    resetLoginSplash()
    return () => registerTrainingDashboardQueryClient(null)
  }, [queryClient])

  useEffect(() => {
    if (typeof requestIdleCallback === 'undefined') return
    const id = requestIdleCallback(() => {
      void import('@/components/command/CommandPalette')
      void import('@/components/notifications/NotificationPopupHost')
    })
    return () => cancelIdleCallback(id)
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <QueryFetchTopLoader />
      <WebVitalsReporter />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        storageKey={SALESNEST_THEME_STORAGE_KEY}
        disableTransitionOnChange
        // Landing / marketing: always light. Product app keeps stored preference.
        forcedTheme={marketingLight ? 'light' : undefined}
      >
        <AppearanceRootSync />
        {sandbox ? null : <RepHomeQuerySync />}
        {children}
        {sandbox ? null : <AuthLoginSplashHost />}
        {sandbox ? null : <NotificationPopupHost />}
        <CookieConsentHost />
        {sandbox ? null : <CommandPalette />}
      </ThemeProvider>
    </QueryClientProvider>
  )
}
