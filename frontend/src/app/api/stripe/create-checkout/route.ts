import { NextRequest, NextResponse } from 'next/server';

/** Forwards checkout to FastAPI. Entitlements are still granted only by the webhook. */
export async function POST(req: NextRequest) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  const auth = req.headers.get('authorization') || '';
  const unit = req.headers.get('x-salesnest-unit-id') || '';
  const body = await req.text();

  try {
    const upstream = await fetch(`${apiUrl}/api/billing/checkout`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(auth ? { authorization: auth } : {}),
        ...(unit ? { 'x-salesnest-unit-id': unit } : {}),
      },
      body,
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Checkout proxy failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
