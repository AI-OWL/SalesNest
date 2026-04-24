import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function SettingsLoading() {
  return <SalesNestGenericRouteSkeleton page="Settings" detail="loading preferences and workspace" maxWidthClassName="max-w-[960px]" />;
}
