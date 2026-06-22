'use client'

import Link from 'next/link'
import { ArrowRight, Plug } from 'lucide-react'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { cn } from '@/lib/utils'

const actionClass =
  'inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]'

type HeaderActionProps = {
  className?: string
}

export function CallCaptureIntegrationsHeaderAction({ className }: HeaderActionProps) {
  return (
    <Link href="/settings/integrations?tab=call-capture" className={cn(actionClass, className)}>
      {CALL_CAPTURE_REVIEW.linkCta}
      <ArrowRight className="size-3.5 opacity-70" aria-hidden />
    </Link>
  )
}

export function WorkspaceIntegrationsHeaderAction({ className }: HeaderActionProps) {
  return (
    <Link href="/settings/integrations?tab=workspace" className={cn(actionClass, className)}>
      <Plug className="size-3.5 text-[color:var(--t2)]" aria-hidden />
      Manage integrations
      <ArrowRight className="size-3.5 opacity-70" aria-hidden />
    </Link>
  )
}
