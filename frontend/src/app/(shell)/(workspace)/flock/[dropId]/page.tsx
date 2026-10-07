import { DropThread } from '@/features/deal-feed';

export default function FlockDropPage({ params }: { params: { dropId: string } }) {
  return <DropThread dropId={params.dropId} />;
}
