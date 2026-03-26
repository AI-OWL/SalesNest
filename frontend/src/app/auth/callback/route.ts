import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

function parsePublicOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.replace(/\/$/, '').trim();
  if (!trimmed) return null;
  try {
    const base = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
    return new URL(base).origin;
  } catch {
    return null;
  }
}

/**
 * Google SSO sets `sn_oauth=google` on redirectTo (see authStore). Server-side redirects must use
 * NEXT_PUBLIC_SITE_URL (or NEXT_PUBLIC_APP_URL) when `request.url` reflects an internal Docker/proxy
 * host; other flows keep `request.url` origin so sessions stay aligned with the browser host.
 *
 * We never trust `x-forwarded-proto` / `x-forwarded-host` unless the resulting origin matches one of
 * those env-configured origins — spoofed forwarded headers would otherwise be an open redirect.
 */
function getPublicRedirectOrigin(request: NextRequest, requestUrl: URL): string {
  const siteOrigin = parsePublicOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const appOrigin = parsePublicOrigin(process.env.NEXT_PUBLIC_APP_URL);
  const trusted = new Set<string>(
    [siteOrigin, appOrigin].filter((o): o is string => Boolean(o))
  );
  const defaultOrigin = siteOrigin ?? appOrigin ?? null;

  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (defaultOrigin && forwardedHost && trusted.size > 0 && (proto === 'http' || proto === 'https')) {
    try {
      const candidate = new URL(`${proto}://${forwardedHost}`).origin;
      if (trusted.has(candidate)) return candidate;
    } catch {
      /* continue */
    }
  }

  if (defaultOrigin) return defaultOrigin;

  return requestUrl.origin;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const isGoogleSsoCallback = requestUrl.searchParams.get('sn_oauth') === 'google';
  const origin = isGoogleSsoCallback
    ? getPublicRedirectOrigin(request, requestUrl)
    : requestUrl.origin;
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
