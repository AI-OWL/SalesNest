import { Suspense } from 'react';
import { McpConsent } from '@/features/revenue/OAuthPages';

export const metadata = { referrer: 'no-referrer' };

export default function AuthorizePage() {
  return <Suspense fallback={null}><McpConsent /></Suspense>;
}
