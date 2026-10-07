import { PracticePicker } from '@/features/open-house/components/PracticePicker';

export default function OpenHousePracticePage({ params }: { params: { listingId: string } }) {
  return <PracticePicker listingId={params.listingId} />;
}
