import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function LegacySettingLoading() {
  return <SalesNestGenericRouteSkeleton page="Settings" detail="loading preferences" maxWidthClassName="max-w-[960px]" />;
}
