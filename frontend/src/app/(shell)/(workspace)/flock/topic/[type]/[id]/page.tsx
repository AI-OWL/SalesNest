import { notFound } from 'next/navigation';
import { EntityHub } from '@/features/deal-feed';
import type { HubType } from '@/features/deal-feed/api';

const HUB_TYPES: readonly HubType[] = ['company', 'domain', 'hashtag'];

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export default function FlockTopicPage({ params }: { params: { type: string; id: string } }) {
  const type = HUB_TYPES.find((item) => item === params.type);
  const id = decode(params.id);
  if (!type || !id) notFound();
  return <EntityHub entityType={type} entityId={id} />;
}
