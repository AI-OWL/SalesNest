import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { CommandCenterRouteSkeletonContent } from '@/components/ui/SalesNestSkeletonSections';

export default function WorkspaceLoading() {
  return (
    <HatchLeadLibraryPageChrome className="flex min-h-0 flex-1 flex-col" flat>
      <div aria-busy aria-label="Loading command center">
        <CommandCenterRouteSkeletonContent />
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
