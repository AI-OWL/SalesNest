import { notFound } from 'next/navigation';
import { NewsDetail } from '@/features/deal-feed';
import { parseNewsKind } from '@/features/deal-feed/model';

function decode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export default function FlockNewsItemPage({ params }: { params: { kind: string; id: string } }) {
  const kind = parseNewsKind(params.kind);
  const id = decode(params.id);
  if (!kind || !id) notFound();
  return <NewsDetail key={`${kind}:${id}`} kind={kind} id={id} />;
}
