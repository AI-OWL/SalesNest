import { PageHeader } from '@/components/ui/PageHeader'

export default async function LibraryTrackDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        overline="Track"
        title={`Track ${id}`}
        description="Review track structure, linked modules, and assignment defaults. Full track management UI will live here."
        backHref="/library"
        backLabel="Back to library"
      />
      <div className="px-7 pb-7 text-sm" style={{ color: 'var(--t2)' }}>
        <p className="m-0">Track detail UI will live here.</p>
      </div>
    </div>
  )
}
