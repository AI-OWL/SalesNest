import dynamic from 'next/dynamic'

const SkillsAnalyticsClient = dynamic(() => import('./SkillsAnalyticsClient'), {
  loading: () => (
    <div className="flex min-h-[50vh] items-center justify-center p-8">
      <div
        className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-500/40 border-t-emerald-500"
        aria-hidden
      />
    </div>
  ),
})

export default function SkillsAnalyticsPage() {
  return <SkillsAnalyticsClient />
}
