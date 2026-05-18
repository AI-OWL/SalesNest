import dynamic from 'next/dynamic';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

const DealDebriefClient = dynamic(() => import('./DealDebriefClient'), {
  ssr: false,
  loading: () => <RouteLoadingFallback label="Loading debrief" />,
});

export default function DealDebriefPage() {
  return <DealDebriefClient />;
}
