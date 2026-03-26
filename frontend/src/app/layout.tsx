import type { Metadata } from 'next'
import Script from 'next/script'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from '@/providers/Providers'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
})

export const metadata: Metadata = {
  title: 'SalesNest',
  description: 'AI-powered sales training platform',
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
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body className={`${inter.className} min-h-screen bg-background antialiased`}>
        {CANONICAL_HOST_REDIRECT_JS ? (
          <Script
            id="salesnest-canonical-host"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: CANONICAL_HOST_REDIRECT_JS }}
          />
        ) : null}
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  )
}