'use client'

import Link from 'next/link'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowLeft, Copy, Shield } from 'lucide-react'
import { useState } from 'react'

export default function ConnectLeadSourcesPage() {
  const [copied, setCopied] = useState(false)
  const inbox = 'leads+abc123@salesnest.io'

  const copyInbox = async () => {
    try {
      await navigator.clipboard.writeText(inbox)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ignore */
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto max-w-3xl space-y-8 px-4 py-8">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/leads">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to leads
              </Link>
            </Button>
          </div>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              Connect lead sources
            </h1>
            <p className="mt-2 text-muted-foreground">
              Pull leads automatically from every platform where buyers browse.
            </p>
          </div>

          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="flex gap-3 py-4 text-sm text-amber-50/90">
              <Shield className="mt-0.5 h-5 w-5 shrink-0" />
              <p>
                By connecting lead sources, you agree to handle consumer data in accordance with
                applicable privacy laws. SalesNest stores lead data securely and does not sell it to
                third parties.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Social platforms</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <SourceRow
                title="Facebook & Instagram"
                subtitle="Webhook: configure in Meta Business Suite with your org-specific URL."
                status="connected"
                detail="Receiving leads in real-time when page tokens are configured."
              />
              <SourceRow
                title="TikTok"
                subtitle="TikTok Lead Gen — register webhook in TikTok Ads Manager."
                status="disconnected"
                detail="Best for under-35 buyers."
              />
              <SourceRow
                title="Google Lead Form Extensions"
                subtitle="Highest-intent leads from Search and YouTube."
                status="disconnected"
                detail="Set webhook URL + shared secret in Google Ads."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Automotive platforms (ADF email)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-muted-foreground">
              <p>
                AutoTrader, KBB, Cars.com, and CarGurus can send ADF emails. Forward them to your
                SalesNest inbox or connect IMAP in settings.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-muted px-2 py-1 text-foreground">{inbox}</code>
                <Button type="button" variant="outline" size="sm" onClick={copyInbox}>
                  <Copy className="mr-2 h-4 w-4" />
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <p className="text-xs">Status: polling cadence depends on your mail integration.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Enrichment & AI</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              <StatusPill label="People Data Labs" state="Configure API key in backend" />
              <StatusPill label="FullContact" state="Configure API key in backend" />
              <StatusPill label="US Census" state="Active (no key)" />
              <StatusPill label="AI Persona Engine" state="GPT-4o pipeline" />
            </CardContent>
          </Card>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}

function SourceRow({
  title,
  subtitle,
  detail,
  status,
}: {
  title: string
  subtitle: string
  detail: string
  status: 'connected' | 'disconnected'
}) {
  const on = status === 'connected'
  return (
    <div className="flex flex-col gap-2 border-b border-border/40 pb-4 last:border-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <div className="font-medium text-foreground">{title}</div>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </div>
      <div
        className={
          on
            ? 'text-xs font-medium text-emerald-400'
            : 'text-xs font-medium text-muted-foreground'
        }
      >
        {on ? '● Connected' : '○ Not connected'}
      </div>
    </div>
  )
}

function StatusPill({ label, state }: { label: string; state: string }) {
  return (
    <div className="rounded-lg border border-border/50 bg-card/50 px-3 py-2">
      <div className="font-medium text-foreground">{label}</div>
      <div className="text-xs text-muted-foreground">{state}</div>
    </div>
  )
}
