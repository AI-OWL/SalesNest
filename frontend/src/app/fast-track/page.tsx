import dynamic from 'next/dynamic';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

const FastTrackClient = dynamic(() => import('./FastTrackClient'), {
  loading: () => <RouteLoadingFallback label="Loading fast track" />,
});

export default function FastTrackPage() {
  return <FastTrackClient />;
}
