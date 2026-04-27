import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function OnboardingLoading() {
  return <SalesNestGenericRouteSkeleton page="Onboarding" detail="loading your setup steps" maxWidthClassName="max-w-[720px]" />;
}
