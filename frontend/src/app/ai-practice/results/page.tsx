import { Suspense } from 'react';
import AIPracticeResultsClient from './AIPracticeResultsClient';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

export default function Page() {
  return (
    <Suspense fallback={<RouteLoadingFallback label="Loading results" />}>
      <AIPracticeResultsClient />
    </Suspense>
  );
}
