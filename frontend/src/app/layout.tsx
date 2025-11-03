import type { Metadata } from 'next'
import './globals.css'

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
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
