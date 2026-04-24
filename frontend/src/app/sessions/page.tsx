import { Suspense } from 'react'
import { fetchSessionsData } from '@/lib/api/sessions'
import SessionsPageClient from './SessionsPageClient'
import { SessionsRouteSkeleton } from './SessionsRouteSkeleton'

/** Fresh server read on each visit so Suspense + `loading.tsx` can run predictably. */
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default function SessionsPage() {
  return (
    <Suspense fallback={<SessionsRouteSkeleton />}>
      <SessionsData />
    </Suspense>
  )
}

async function SessionsData() {
  const data = await fetchSessionsData()
  return <SessionsPageClient data={data} />
}
