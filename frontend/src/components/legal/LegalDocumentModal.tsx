'use client'

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { LegalDocumentContent } from '@/components/legal/LegalDocumentContent'
import type { LegalDocument } from '@/content/legal/types'
import { cn } from '@/lib/utils'

type LegalDocumentModalProps = {
  document: LegalDocument | null
  open: boolean
  onOpenChange: (open: boolean) => void
  variant?: 'default' | 'auth'
}

/** Solid popup shell — matches TeamMemberCrudDialogs / ScenarioPreviewDialog (no transparent panels). */
const MODAL_SHELL = {
  default:
    'flex max-h-[min(90dvh,780px)] flex-col gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] ring-0 sm:max-w-2xl',
  auth:
    'flex max-h-[min(90dvh,780px)] w-full flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-transparent p-0 shadow-none ring-0 sm:max-w-2xl',
} as const

export function LegalDocumentModal({
  document,
  open,
  onOpenChange,
  variant = 'default',
}: LegalDocumentModalProps) {
  const isAuth = variant === 'auth'

  const modalBody = document ? (
    <>
      <DialogHeader
        className={cn(
          'shrink-0 space-y-3 border-b px-6 py-5 text-left',
          isAuth
            ? 'sn-legal-modal-header border-[color:var(--border)]'
            : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
        )}
      >
        <DialogTitle
          className={cn(
            'text-xl font-semibold tracking-tight sm:text-[1.35rem]',
            isAuth ? 'text-[color:var(--text)]' : 'text-[color:var(--t1)]',
          )}
        >
          {document.title}
        </DialogTitle>
      </DialogHeader>

      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5',
          isAuth ? 'sn-legal-modal-body sn-legal-scroll' : 'bg-[color:var(--s2)] sn-v3-scrollbar',
        )}
      >
        <LegalDocumentContent document={document} variant={isAuth ? 'auth' : 'default'} />
      </div>

      <DialogFooter
        className={cn(
          'mt-0 mb-0 shrink-0 flex-row items-center justify-end gap-3 rounded-none border-t px-6 pt-4 pb-6',
          isAuth ? 'sn-legal-modal-footer' : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
        )}
      >
        <Button
          type="button"
          size="default"
          className={cn(
            'shrink-0 px-5',
            isAuth && 'border-0 bg-[color:var(--brand)] text-white hover:bg-[color:var(--brand-hover)]',
          )}
          onClick={() => onOpenChange(false)}
        >
          Got it
        </Button>
      </DialogFooter>
    </>
  ) : null

  return (
    <Dialog open={open && Boolean(document)} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className={MODAL_SHELL[variant]}
      >
        {isAuth ? (
          <div className="obsidian-cosmos sn-legal-modal flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
            {modalBody}
          </div>
        ) : (
          modalBody
        )}
      </DialogContent>
    </Dialog>
  )
}
