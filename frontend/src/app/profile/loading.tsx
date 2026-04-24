import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function ProfileLoading() {
  return <SalesNestGenericRouteSkeleton page="Profile" detail="loading your profile and stats" maxWidthClassName="max-w-[960px]" />;
}
