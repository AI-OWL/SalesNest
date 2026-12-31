import { notFound } from 'next/navigation';
import { RevenueView } from '@/features/revenue/RevenueView';
import { REP_VIEWS } from '@/features/revenue/views';

export default function RepAppPage({ params }: { params: { slug: string[] } }) {
  const [a, b, ...rest] = params.slug;
  if (a === 'deals' && b && !rest.length) return <RevenueView key={b} view="deal" id={b} />;
  if (b || !REP_VIEWS.includes(a)) notFound();
  return <RevenueView key={a} view={a} />;
}
