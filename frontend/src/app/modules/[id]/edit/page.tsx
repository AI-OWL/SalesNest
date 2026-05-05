import { redirect } from 'next/navigation'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'

export default async function ModulesEditRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(libraryModuleEditorHref(id))
}
