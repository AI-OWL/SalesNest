import { Suspense } from 'react';
import { OAuthCallback } from '@/features/revenue/OAuthPages';

export const metadata = { referrer: 'no-referrer' };

export default function CallbackPage({ params }: { params: { provider: string } }) {
  return <Suspense fallback={null}><OAuthCallback provider={params.provider} /></Suspense>;
}
