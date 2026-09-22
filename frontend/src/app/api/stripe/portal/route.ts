import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  const auth = req.headers.get('authorization') || '';
  const unit = req.headers.get('x-salesnest-unit-id') || '';

  try {
    const upstream = await fetch(`${apiUrl}/api/billing/portal`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(auth ? { authorization: auth } : {}),
        ...(unit ? { 'x-salesnest-unit-id': unit } : {}),
      },
      body: '{}',
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Portal proxy failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
