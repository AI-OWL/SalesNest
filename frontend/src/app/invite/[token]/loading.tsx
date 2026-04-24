import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function InviteTokenLoading() {
  return <SalesNestGenericRouteSkeleton page="Invitation" detail="loading invite details" maxWidthClassName="max-w-[720px]" />;
}
