import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Same in-app loader as admin Analytics: top bar only. */
export default function HatchLearnAnalyticsLoading() {
  return <RouteMorphLoading label="Loading analytics" variant="embedded" />;
}
