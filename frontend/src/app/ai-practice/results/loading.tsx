import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function AiPracticeResultsLoading() {
  return <SalesNestGenericRouteSkeleton page="Practice results" detail="loading scores and feedback" maxWidthClassName="max-w-[960px]" />;
}
