import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function PricingLoading() {
  return <SalesNestGenericRouteSkeleton page="Pricing" detail="loading plans and features" maxWidthClassName="max-w-[960px]" />;
}
