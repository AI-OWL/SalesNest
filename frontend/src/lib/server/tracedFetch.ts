import { headers } from 'next/headers';
import { traceparent } from '@/lib/api/trace';

export const backendBase = () => (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

/** Calls FastAPI from Server Actions and Server Components, carrying the request's trace context. */
export function tracedFetch(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  return fetch(`${backendBase()}${path}`, {
    cache: 'no-store',
    ...init,
    headers: { ...init.headers, traceparent: traceparent(headers().get('traceparent')) },
  });
}
