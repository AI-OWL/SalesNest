import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function SessionDebriefLoading() {
  return <SalesNestGenericRouteSkeleton page="Debrief" detail="loading coaching notes and scores" maxWidthClassName="max-w-[960px]" />;
}
