import { LoadingStatus, SkText, SnLoadingBar } from '@/components/ui/SalesNestSkeleton'
import { SkPageHeader, SkTable } from '@/components/ui/SalesNestSkeletonSections'

/** Shared skeleton for `/sessions` — used by `loading.tsx` and Suspense fallbacks. */
export function SessionsRouteSkeleton() {
  return (
    <>
      <SnLoadingBar />
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-8 sm:px-8">
        <SkPageHeader />
        <LoadingStatus page="Sessions" detail="Loading practice history and scores" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-border/70 p-5 dark:border-white/[0.08]"
              style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
            >
              <SkText width={72} height={10} borderRadius={4} className="mb-4" />
              <SkText width={56} height={28} borderRadius={6} className="mb-2" />
              <SkText width="100%" height={12} borderRadius={4} />
            </div>
          ))}
        </div>
        <div
          className="rounded-2xl border p-5 dark:border-white/[0.08]"
          style={{ background: 'var(--bg-1)', borderColor: 'var(--border-1)' }}
        >
          <div className="mb-4 flex flex-wrap gap-2">
            <SkText width={120} height={32} borderRadius={8} />
            <SkText width={200} height={32} borderRadius={8} />
          </div>
          <SkTable rows={6} showFilter />
        </div>
      </div>
    </>
  )
}
