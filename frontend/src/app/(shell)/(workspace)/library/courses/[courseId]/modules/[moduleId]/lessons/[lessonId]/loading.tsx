import { RouteMorphLoading } from '@/components/ui/route-morph-loading'

export default function LibraryLessonDetailLoading() {
  return (
    <div
      className="flex min-h-[50vh] flex-1 flex-col bg-[color:var(--bg)]"
      aria-busy="true"
    >
      <RouteMorphLoading label="Loading lesson" variant="embedded" />
    </div>
  )
}
