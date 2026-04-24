'use client'

import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { ObsidianLoginView } from '@/components/auth/obsidian-login/ObsidianLoginView'

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#09090f]">
          <Loader2 className="h-8 w-8 animate-spin text-[#3dffc0]" aria-hidden />
        </div>
      }
    >
      <ObsidianLoginView />
    </Suspense>
  )
}
