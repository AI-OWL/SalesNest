import dynamic from 'next/dynamic'

const TrainingHomeClient = dynamic(() => import('./TrainingHomeClient'), {
  loading: () => (
    <div className="flex min-h-[50vh] items-center justify-center p-8">
      <div
        className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent"
        aria-hidden
      />
    </div>
  ),
})

export default function TrainingPage() {
  return <TrainingHomeClient />
}
