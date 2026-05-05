import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Main column only — same box morph as other in-app routes; sidebar stays in AppShell. */
export default function DashboardGroupLoading() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--bg)]">
      <RouteMorphLoading label="Loading command center" variant="embedded" />
    </div>
  );
}
