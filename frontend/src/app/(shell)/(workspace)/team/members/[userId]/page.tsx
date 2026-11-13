import { TeamMemberDetailClient } from '@/features/team/TeamMemberDetailClient'

export default function TeamMemberPage({ params }: { params: { userId: string } }) {
  return <TeamMemberDetailClient userId={params.userId} />
}
