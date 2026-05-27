import dynamic from 'next/dynamic'
import { InAppRouteLoading } from '@/components/layout/InAppRouteLoading'

const SkillsAnalyticsClient = dynamic(() => import('./SkillsAnalyticsClient'), {
  loading: () => <InAppRouteLoading label="Loading team skill analytics" />,
})

export default function SkillsAnalyticsPage() {
  return <SkillsAnalyticsClient />
}
