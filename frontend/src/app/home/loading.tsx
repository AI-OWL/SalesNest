import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function HomeLoading() {
  return (
    <SalesNestGenericRouteSkeleton
      page="Home"
      detail="loading your dashboard and activity"
      variant="workspace"
    />
  );
}
