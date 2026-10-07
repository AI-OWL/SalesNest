import { VisitorNotes } from '@/features/open-house/components/VisitorNotes';

export default function OpenHouseVisitorNotesPage({ params }: { params: { listingId: string } }) {
  return <VisitorNotes listingId={params.listingId} />;
}
