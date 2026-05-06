import { Suspense } from 'react'
import { getLibraryPageData } from '@/lib/library/getLibraryPageData'
import { ModuleCreatePageClient } from '@/components/library/ModuleCreatePageClient'

export const dynamic = 'force-dynamic'

export default async function LibraryCreatePage() {
  const { tracks } = await getLibraryPageData()
  return (
    <Suspense fallback={<div className="min-h-[40vh] flex-1 bg-[color:var(--bg)]" aria-hidden />}>
      <ModuleCreatePageClient initialTracks={tracks} />
    </Suspense>
  )
}
