import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/** Canonical URL is `/companydna`; old `/company-dna` links redirect once. */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === '/company-dna' || pathname.startsWith('/company-dna/')) {
    const url = request.nextUrl.clone()
    url.pathname = `/companydna${pathname.slice('/company-dna'.length)}`
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/company-dna', '/company-dna/:path*'],
}
