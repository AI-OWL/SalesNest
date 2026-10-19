import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Same in-app loader as Library, Team, and Hatch admin: top bar only. */
export default function AnalyticsLoading() {
  return <RouteMorphLoading label="Loading analytics" variant="embedded" />;
}
