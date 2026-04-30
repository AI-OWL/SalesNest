import { redirect } from 'next/navigation'

export default async function LibraryModuleEditRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!id) redirect('/library')
  redirect(`/library/${id}`)
}
