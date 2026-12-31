'use client'

import Link from 'next/link'
import { ArrowRight, Plug } from 'lucide-react'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { cn } from '@/lib/utils'
import { QUIET_BTN } from '@/components/overview/huddleUi'

const actionClass = QUIET_BTN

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
