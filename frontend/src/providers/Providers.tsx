'use client'

import { ReactNode, useLayoutEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { CommandPalette } from '@/components/command/CommandPalette'
import { NotificationPopupHost } from '@/components/notifications/NotificationPopupHost'
import { AppearanceRootSync } from '@/components/providers/AppearanceRootSync'
import { WebVitalsReporter } from '@/components/perf/WebVitalsReporter'
import { registerTrainingDashboardQueryClient } from '@/features/training/dashboardQuery'
import { defaultQueryClientOptions } from '@/lib/reactQuery/queryDefaults'

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: defaultQueryClientOptions,
      })
  )

  useLayoutEffect(() => {
    registerTrainingDashboardQueryClient(queryClient)
    return () => registerTrainingDashboardQueryClient(null)
  }, [queryClient])

  return (
    <QueryClientProvider client={queryClient}>
      <WebVitalsReporter />
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        forcedTheme="dark"
        enableSystem={false}
        storageKey="salesnest-theme"
      >
        <AppearanceRootSync />
        {children}
        <NotificationPopupHost />
        <CommandPalette />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
