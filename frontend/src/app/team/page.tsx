import { Suspense } from 'react'
import { fetchSessionsData } from '@/lib/api/sessions'
import TeamPageClient from '@/app/team/TeamPageClient'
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
  return <TeamPageClient data={data} />
}
