import { redirect } from 'next/navigation'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'

export default async function LibraryModuleEditRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!id) redirect('/library')
  redirect(libraryModuleEditorHref(id))
}
