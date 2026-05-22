'use client'

import { Loader2, RefreshCw, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ParsedProgramOutline, resetLessonStubsInBrief } from '@/components/library/module-create/ParsedProgramOutline'
import { cn } from '@/lib/utils'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  brief: string
  onBriefChange: (next: string) => void
  /** Ask coach for a new brief (same session). */
  onRegenerateWithCoach?: () => Promise<void>
  regenBusy?: boolean
}

export function ProgramOutlineEditModal({
  open,
  onOpenChange,
  brief,
  onBriefChange,
  onRegenerateWithCoach,
  regenBusy,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        overlayClassName="bg-black/65 backdrop-blur-sm"
        className={cn(
          'max-h-[min(92vh,900px)] w-[min(96vw,720px)] max-w-none gap-0 overflow-hidden border-0 bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-2xl ring-1 ring-white/[0.07] sm:max-w-none',
        )}
      >
        <DialogHeader className="border-b border-white/[0.07] px-5 py-4 text-left">
          <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Edit program outline
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)]">
            Adjust course title, modules, lessons, and guardrails. Use <strong className="font-medium text-[color:var(--t1)]">Refine with coach</strong> for a fresh Hatch pass on the brief, or <strong className="font-medium text-[color:var(--t1)]">Reset lesson stubs</strong> to restore default lesson scaffolding.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[min(72vh,720px)] overflow-y-auto px-4 py-4 sm:px-5">
          <ParsedProgramOutline brief={brief} onBriefChange={onBriefChange} />

          <div className="mt-6 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Raw outline</p>
              <span className="text-[11px] text-[color:var(--t3)]">Synced</span>
            </div>
            <textarea
              value={brief}
              onChange={(e) => onBriefChange(e.target.value)}
              rows={10}
              spellCheck
              maxLength={8000}
              className="w-full resize-y rounded-xl border-0 bg-[color:var(--s1)]/45 px-3 py-3 font-mono text-[12px] leading-[1.75] text-[color:var(--t1)] shadow-none ring-1 ring-inset ring-white/[0.08] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]"
            />
          </div>
        </div>

        <DialogFooter className="border-t border-white/[0.07] bg-[color:var(--s3)]/25 px-4 py-4 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full border-[color:var(--line)] bg-transparent text-[color:var(--t2)]"
              onClick={() => onBriefChange(resetLessonStubsInBrief(brief))}
            >
              <RefreshCw className="mr-1.5 size-3.5" aria-hidden />
              Reset lesson stubs
            </Button>
            {onRegenerateWithCoach ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full border-[color:var(--bb)] bg-[color:var(--bt)]/30 text-[color:var(--blue)]"
                disabled={regenBusy}
                onClick={() => void onRegenerateWithCoach()}
              >
                {regenBusy ? (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Sparkles className="mr-1.5 size-3.5" aria-hidden />
                )}
                Refine with coach
              </Button>
            ) : null}
          </div>
          <Button type="button" className="rounded-full bg-[color:var(--blue)] px-5 text-white" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
