import { ModuleDetailPage } from '@/features/module-library/ModuleDetailPage';

export default async function LibraryModuleDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ModuleDetailPage moduleId={id} />;
}
