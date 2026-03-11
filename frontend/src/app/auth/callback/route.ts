import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const origin = requestUrl.origin;
  const code = requestUrl.searchParams.get('code');
  const type = requestUrl.searchParams.get('type');
  const redirect = requestUrl.searchParams.get('redirect');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('[Auth callback] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY');
    return NextResponse.redirect(`${origin}/auth/login?error=Server+configuration+error`);
  }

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

  // Redirect to requested path (e.g. /invite/xxx) or home (reject protocol-relative or absolute URLs)
  const safeRedirect =
    typeof redirect === 'string' &&
    redirect.startsWith('/') &&
    !redirect.startsWith('//')
      ? redirect
      : '/home';
  const destination = safeRedirect;
  const res = NextResponse.redirect(`${origin}${destination}`);
  cookiesToSet.forEach((c) => res.cookies.set(c.name, c.value, (c.options as object) ?? {}));
  return res;
}
