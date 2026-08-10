import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

export default function WorkspaceLoading() {
  return (
    <HatchLeadLibraryPageChrome className="flex min-h-0 flex-1 flex-col" flat>
      <div aria-busy aria-label="Loading workspace">
        <RouteMorphLoading label="Loading workspace" variant="embedded" />
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
