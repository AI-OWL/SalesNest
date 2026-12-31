import { Suspense } from 'react';
import { AnalyticsHub } from '@/components/analytics/hub/AnalyticsHub';

export default function AnalyticsOverviewPage() {
  return (
    <Suspense fallback={null}>
      <AnalyticsHub />
    </Suspense>
  );
}
