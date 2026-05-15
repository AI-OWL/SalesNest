import dynamic from 'next/dynamic'

const SkillsAnalyticsClient = dynamic(() => import('./SkillsAnalyticsClient'), {
  loading: () => (
    <div className="flex min-h-[50vh] items-center justify-center p-8">
      <div
        className="h-10 w-10 animate-spin rounded-full border-2 border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] border-t-[color:var(--blue)]"
        aria-hidden
      />
    </div>
  ),
})

export default function SkillsAnalyticsPage() {
  return <SkillsAnalyticsClient />
}
