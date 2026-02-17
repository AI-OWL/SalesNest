import type { Metadata } from 'next'
import './globals.css'
import { Providers } from '@/providers/Providers'

export const metadata: Metadata = {
  title: 'SalesNest',
  description: 'AI-powered sales training platform',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  )
}