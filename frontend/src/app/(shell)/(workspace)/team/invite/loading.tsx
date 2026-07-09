import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function TeamInviteLoading() {
  return (
    <SalesNestGenericRouteSkeleton
      page="Team invite"
      detail="loading invitation details"
      maxWidthClassName="max-w-[1400px]"
    />
  );
}
