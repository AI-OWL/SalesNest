import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function TrainingSessionResultsLoading() {
  return <SalesNestGenericRouteSkeleton page="Results" detail="loading outcome summary" maxWidthClassName="max-w-[960px]" />;
}
