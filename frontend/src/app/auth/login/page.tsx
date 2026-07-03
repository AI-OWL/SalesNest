'use client'

import '@/styles/obsidian-cosmos.css'
import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthPage } from '@/components/ui/auth-page'

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="obsidian-cosmos sn-auth-shell flex min-h-[100dvh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[color:var(--brand)]" aria-hidden />
        </div>
      }
    >
      <AuthPage />
    </Suspense>
  )
}
