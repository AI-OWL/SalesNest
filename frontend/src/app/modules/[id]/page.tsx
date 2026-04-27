import { redirect } from 'next/navigation';

export default async function ModulesModuleRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/library/${id}`);
}
