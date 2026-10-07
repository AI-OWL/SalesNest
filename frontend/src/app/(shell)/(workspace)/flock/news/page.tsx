import { NewsBrowser } from '@/features/deal-feed';
import { parseNewsLens } from '@/features/deal-feed/model';

export default function FlockNewsPage({ searchParams }: { searchParams: { lens?: string | string[] } }) {
  const raw = Array.isArray(searchParams.lens) ? searchParams.lens[0] : searchParams.lens;
  const lens = parseNewsLens(raw);
  return <NewsBrowser key={lens} lens={lens} />;
}
