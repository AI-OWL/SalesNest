import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function TrainingSessionReportLoading() {
  return <SalesNestGenericRouteSkeleton page="Session report" detail="loading scores and highlights" maxWidthClassName="max-w-[960px]" />;
}
