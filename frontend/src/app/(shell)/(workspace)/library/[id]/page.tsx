import { LibraryModuleDetailPage } from '@/components/library/LibraryModuleDetailPage'

export default async function LibraryModuleDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <LibraryModuleDetailPage moduleId={id} />
}
