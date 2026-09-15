import { NextRequest, NextResponse } from 'next/server';

/**
 * Compatibility shim: Stripe may still point at the Next.js URL.
 * The real handler is FastAPI POST /api/v1/stripe/webhook (signature verified there).
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('stripe-signature') || '';
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  try {
    const upstream = await fetch(`${apiUrl}/api/v1/stripe/webhook`, {
      method: 'POST',
      headers: {
        'stripe-signature': signature,
        'content-type': 'application/json',
      },
      body: rawBody,
    });
    const data = await upstream.json().catch(() => ({ received: upstream.ok }));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Webhook proxy failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
