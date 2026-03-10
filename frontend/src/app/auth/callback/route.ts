import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const type = requestUrl.searchParams.get('type');
  const redirect = requestUrl.searchParams.get('redirect');
  const origin = requestUrl.origin;

  // Cookie store: exchangeCodeForSession will call setAll; we apply these to the response
  const cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[] = [];

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookies: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookies.forEach((c) => cookiesToSet.push({ name: c.name, value: c.value, options: c.options }));
      },
    },
  });

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error('Auth callback error:', error);
      const res = NextResponse.redirect(`${origin}/auth/login?error=Could+not+authenticate+user`);
      cookiesToSet.forEach((c) => res.cookies.set(c.name, c.value, (c.options as object) ?? {}));
      return res;
    }
  }

  // Redirect to reset-password page for recovery flows
  if (type === 'recovery') {
    const res = NextResponse.redirect(`${origin}/auth/reset-password`);
    cookiesToSet.forEach((c) => res.cookies.set(c.name, c.value, (c.options as object) ?? {}));
    return res;
  }

  // Redirect to requested path (e.g. /invite/xxx) or home
  const destination = redirect && redirect.startsWith('/') ? redirect : '/home';
  const res = NextResponse.redirect(`${origin}${destination}`);
  cookiesToSet.forEach((c) => res.cookies.set(c.name, c.value, (c.options as object) ?? {}));
  return res;
}
