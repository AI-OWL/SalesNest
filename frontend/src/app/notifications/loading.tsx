import { SalesNestGenericRouteSkeleton } from '@/components/ui/SalesNestSkeletonSections';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';

export default function NotificationsLoading() {
  return (
    <SalesNestGenericRouteSkeleton
      page="Notifications"
      detail="Loading your inbox"
      maxWidthClassName={WORKSPACE_CONTENT_MAX}
    />
  );
}
