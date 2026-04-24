import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function AuthLoading() {
  return <SalesNestGenericRouteSkeleton page="Account" detail="loading sign-in" maxWidthClassName="max-w-[480px]" />;
}
