import { FlockProfile } from '@/features/deal-feed';

export default function FlockProfilePage({ params }: { params: { userId: string } }) {
  return <FlockProfile userId={params.userId} />;
}
