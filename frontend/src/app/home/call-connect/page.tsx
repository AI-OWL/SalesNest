'use client'

import { Suspense } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { CallConnectPage } from '@/components/call-capture/CallConnectPage'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

function CallConnectContent() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <CallConnectPage />
      </div>
    </AppShell>
  )
}

export default function CallConnectRoutePage() {
  return (
    <ProtectedRoute
      loadingFallback={
        <AppShell>
          <RouteMorphLoading variant="embedded" label="Loading" />
        </AppShell>
      }
    >
      <Suspense
        fallback={
          <AppShell>
            <RouteMorphLoading variant="embedded" label="Loading" />
          </AppShell>
        }
      >
        <CallConnectContent />
      </Suspense>
    </ProtectedRoute>
  )
}
