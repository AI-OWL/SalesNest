import { Suspense } from 'react';
import TrainingPreparationClient from './TrainingPreparationClient';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

export default function Page() {
  return (
    <Suspense fallback={<RouteLoadingFallback label="Loading preparation" />}>
      <TrainingPreparationClient />
    </Suspense>
  );
}
