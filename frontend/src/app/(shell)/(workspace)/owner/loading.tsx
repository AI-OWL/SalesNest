import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Same in-app loader as hatch admin: top progress bar only. */
export default function OwnerWorkspaceLoading() {
  return <RouteMorphLoading label="Loading owner workspace" variant="embedded" />;
}