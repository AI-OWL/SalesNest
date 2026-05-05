import { Suspense } from 'react'
import { fetchSessionsData } from '@/lib/api/sessions'
import SessionsPageClient from '@/app/sessions/SessionsPageClient'
import { SessionsRouteSkeleton } from '@/app/sessions/SessionsRouteSkeleton'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default function TeamPage() {
  return (
    <Suspense fallback={<SessionsRouteSkeleton />}>
      <TeamSessionsData />
    </Suspense>
  )
}

async function TeamSessionsData() {
  const data = await fetchSessionsData()
  return <SessionsPageClient data={data} listContext="team" />
}
