import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

export default function LibraryCourseDetailLoading() {
  return (
    <div
      className="flex min-h-[min(420px,70dvh)] flex-1 flex-col bg-[color:var(--bg)]"
      aria-busy="true"
    >
      <RouteMorphLoading label="Loading course" variant="embedded" />
    </div>
  )
}
