import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';

export default function NotificationsLoading() {
  return <SalesNestGenericRouteSkeleton page="Notifications" detail="loading alerts and updates" maxWidthClassName="max-w-[960px]" />;
}
