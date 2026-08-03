import type { Metadata } from 'next'
import Script from 'next/script'
import { Inter, Plus_Jakarta_Sans, Syne, DM_Sans, JetBrains_Mono } from 'next/font/google'
import '@/styles/sn-tokens-v3.css'
import './globals.css'
import NextTopLoader from 'nextjs-toploader'
import { Providers } from '@/providers/Providers'
import { cn } from '@/lib/utils'
import { BRAND_ASSETS } from '@/lib/branding/brandAssets'
import { SALESNEST_THEME_INIT_SCRIPT } from '@/lib/theme/salesnestThemeStorageKey'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
  weight: ['300', '400', '500', '600', '700'],
})

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plus-jakarta',
  weight: ['500', '600', '700', '800'],
})

const syne = Syne({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-syne',
  weight: ['700', '800'],
})

const dmSans = DM_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-dm-sans',
  weight: ['300', '400', '500', '600'],
})

const cosmosMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-cosmos-mono',
  weight: ['400', '500'],
})

export const metadata: Metadata = {
  title: 'SalesNest',
  description: 'Hatch-powered sales training platform',
  icons: {
    icon: [
      { url: BRAND_ASSETS.favicon32, sizes: '32x32', type: 'image/png' },
      { url: BRAND_ASSETS.favicon512, sizes: '512x512', type: 'image/png' },
    ],
    shortcut: BRAND_ASSETS.favicon32,
    apple: BRAND_ASSETS.favicon512,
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
        plusJakarta.variable,
        syne.variable,
        dmSans.variable,
        cosmosMono.variable,
        'font-sans',
      )}
      suppressHydrationWarning
    >
      <head>
        {/* Avoid light/dark flash , must run before first paint */}
        <Script
          id="salesnest-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: SALESNEST_THEME_INIT_SCRIPT }}
        />
        {/* Preconnect to Spline CDN , reduces scene load latency */}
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
        <NextTopLoader
          color="var(--blue)"
          showSpinner={false}
          height={3}
          shadow={false}
          zIndex={2147483647}
        />
        <Providers>
          <div className="sn-headings-consistent flex h-[100dvh] min-h-0 flex-col overflow-hidden">
            <div className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden">{children}</div>
          </div>
        </Providers>
      </body>
    </html>
  )
}
