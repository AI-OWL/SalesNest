import type { Metadata } from 'next'
import Script from 'next/script'
import localFont from 'next/font/local'
import '@/styles/sn-tokens-v3.css'
import './globals.css'
import NextTopLoader from 'nextjs-toploader'
import { Providers } from '@/providers/Providers'
import { cn } from '@/lib/utils'
import { BRAND_ASSETS } from '@/lib/branding/brandAssets'
import { SALESNEST_THEME_INIT_SCRIPT } from '@/lib/theme/salesnestThemeStorageKey'

// Self-hosted fonts — next/font/google intermittently fails in Docker/CI when Google
// returns extensionless /l/font?kit=… URLs (TypeError reading '1' in google/loader.js).
const inter = localFont({
  src: [
    { path: './fonts/Inter-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/Inter-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/Inter-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/Inter-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-inter',
})

const newsreader = localFont({
  src: [
    { path: './fonts/Newsreader-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/Newsreader-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: './fonts/Newsreader-latin-500-italic.woff2', weight: '500', style: 'italic' },
    { path: './fonts/Newsreader-latin-600-italic.woff2', weight: '600', style: 'italic' },
  ],
  display: 'swap',
  variable: '--font-newsreader',
  adjustFontFallback: false,
})

const cosmosMono = localFont({
  src: [
    { path: './fonts/JetBrainsMono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/JetBrainsMono-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-cosmos-mono',
})

export const metadata: Metadata = {
  title: 'SalesNest',
  description: 'Hatch-powered sales training platform',
  icons: {
    icon: [{ url: BRAND_ASSETS.favicon512, sizes: '512x512', type: 'image/png' }],
    shortcut: BRAND_ASSETS.favicon512,
    apple: BRAND_ASSETS.favicon512,
  },
  openGraph: {
    title: 'SalesNest',
    description: 'Hatch-powered sales training platform',
    images: [{ url: BRAND_ASSETS.ogImage, width: 1200, height: 630, alt: 'SalesNest' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SalesNest',
    description: 'Hatch-powered sales training platform',
    images: [BRAND_ASSETS.ogImage],
  },
}

/** Baked at build (FRONTEND_PUBLIC_URL). Used to escape Docker-only hostnames in the browser. */
const CANONICAL_PUBLIC_URL_RAW =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '').trim() ||
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '').trim() ||
  ''

const CANONICAL_HOST_REDIRECT_JS =
  CANONICAL_PUBLIC_URL_RAW.length > 0
    ? `!function(){try{var c=new URL(${JSON.stringify(
        CANONICAL_PUBLIC_URL_RAW
      )}).origin;var h=location.hostname;var local=h==="localhost"||h==="127.0.0.1";var bad=/^[0-9a-f]{12}$/i.test(h)||/^[0-9a-f]{8,16}$/i.test(h)&&h.indexOf(".")<0;if(!bad||local)return;if(location.origin===c)return;location.replace(c+location.pathname+location.search+location.hash)}catch(e){}}();`
    : ''

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      className={cn(
        inter.variable,
        newsreader.variable,
        cosmosMono.variable,
        'font-sans',
      )}
      suppressHydrationWarning
    >
      <head>
        {/* Avoid light/dark flash — must run before first paint */}
        <Script
          id="salesnest-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: SALESNEST_THEME_INIT_SCRIPT }}
        />
        {/* Preconnect to Spline CDN — reduces scene load latency */}
        <link rel="preconnect" href="https://prod.spline.design" />
        <link rel="dns-prefetch" href="https://prod.spline.design" />
      </head>
      <body
        className={`${inter.className} bg-background text-foreground font-sans antialiased not-italic`}
        suppressHydrationWarning
      >
        {CANONICAL_HOST_REDIRECT_JS ? (
          <Script
            id="salesnest-canonical-host"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: CANONICAL_HOST_REDIRECT_JS }}
          />
        ) : null}
        <NextTopLoader color="var(--blue)" showSpinner={false} height={3} shadow={false} />
        <Providers>
          <div className="sn-headings-consistent flex h-[100dvh] min-h-0 flex-col overflow-hidden">
            <div className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden">{children}</div>
          </div>
        </Providers>
      </body>
    </html>
  )
}
