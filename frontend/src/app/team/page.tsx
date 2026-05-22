import { Suspense } from 'react'
import { fetchSessionsData } from '@/lib/api/sessions'
import TeamPageClient from '@/app/team/TeamPageClient'
import { TeamRouteSkeleton } from '@/app/team/TeamRouteSkeleton'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default function TeamPage() {
  return (
    <Suspense fallback={<TeamRouteSkeleton />}>
      <TeamSessionsData />
    </Suspense>
  )
}

async function TeamSessionsData() {
  const data = await fetchSessionsData()
  return <TeamPageClient data={data} />
}
