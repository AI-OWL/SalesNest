import { Suspense } from 'react';
import { ResultsView } from '@/features/open-house/components/ResultsView';

export default function OpenHouseResultsPage({ params }: { params: { listingId: string } }) {
  return (
    <Suspense fallback={<p className="text-sm text-[color:var(--t2)]">Loading results…</p>}>
      <ResultsView listingId={params.listingId} />
    </Suspense>
  );
}
