import type { Metadata } from 'next';
import { Assessment } from '@/features/revenue/Assessment';

export const metadata: Metadata = { title: 'Sales assessment', referrer: 'no-referrer', robots: { index: false, follow: false } };

export default function AssessPage({ params }: { params: { token: string } }) {
  return <Assessment token={params.token} />;
}
