import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function RootLoading() {
  return <SalesNestGenericRouteSkeleton page="SalesNest" detail="loading your workspace" maxWidthClassName="max-w-[1200px]" />;
}
