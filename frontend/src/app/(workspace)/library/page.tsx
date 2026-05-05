import { Suspense } from 'react'
import { getLibraryPageData } from '@/lib/library/getLibraryPageData'
import { LibraryBody } from '@/components/library/LibraryBody'

export const dynamic = 'force-dynamic'

export default async function LibraryPage() {
  const { modules, tracks } = await getLibraryPageData()
  return (
    <Suspense fallback={<div className="min-h-[50vh] bg-[color:var(--bg)]" aria-hidden />}>
      <LibraryBody initialModules={modules} initialTracks={tracks} />
    </Suspense>
  )
}
