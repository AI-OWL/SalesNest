import { BriefView } from '@/features/open-house/components/BriefView';

export default function OpenHouseBriefPage({ params }: { params: { listingId: string } }) {
  return <BriefView listingId={params.listingId} />;
}
