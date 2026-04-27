import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function DailyChallengeLoading() {
  return <SalesNestGenericRouteSkeleton page="Daily challenge" detail="loading today’s challenge" maxWidthClassName="max-w-[960px]" />;
}
