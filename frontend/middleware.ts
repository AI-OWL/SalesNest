import { NextResponse, type NextRequest } from "next/server";
import { createMiddlewareClient } from "@supabase/auth-helpers-nextjs";

type UserRole = "superadmin" | "admin" | "manager" | "salesrep";

function normalizeRole(rawRole: unknown): UserRole {
  const value = String(rawRole ?? "").trim().toLowerCase();
  if (value === "superadmin") return "superadmin";
  if (value === "admin") return "admin";
  if (value === "manager") return "manager";
  if (value === "salesrep") return "salesrep";
  // legacy
  if (value === "user" || value === "rep") return "salesrep";
  return "salesrep";
}

const ROLE_LEVEL: Record<UserRole, number> = {
  salesrep: 1,
  manager: 2,
  admin: 3,
  superadmin: 4,
};

function hasMinimumRole(role: UserRole, minimum: UserRole): boolean {
  return (ROLE_LEVEL[role] ?? 0) >= (ROLE_LEVEL[minimum] ?? 999);
}

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();

  // Local-auth dev mode: allow admin routes to load
  const hasSupabaseEnv =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const explicitAuthMode = process.env.NEXT_PUBLIC_AUTH_MODE; // 'local' | 'supabase'
  const forceSupabase = explicitAuthMode === "supabase";
  const isLocalMode = explicitAuthMode === "local" || (!hasSupabaseEnv && !forceSupabase);
  if (isLocalMode) return res;

  const supabase = createMiddlewareClient({ req, res });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    const url = req.nextUrl.clone();
    url.pathname = "/auth/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  // Fetch role once for any protected routes (admin/dashboard)
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", session.user.id)
    .single();

  const role = normalizeRole(profile?.role);

  // Server-side authorization: only manager+ may access /dashboard
  if (req.nextUrl.pathname === "/dashboard") {
    const allowed = hasMinimumRole(role, "manager");
    if (!allowed) {
      const url = req.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
  }

  // Server-side authorization: only admin/superadmin may access /admin/**
  const allowed = role === "admin" || role === "superadmin";

  if (!allowed) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return res;
}

export const config = {
  matcher: ["/admin/:path*", "/dashboard"],
};

