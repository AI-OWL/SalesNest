'use client'

import Link from 'next/link'
import { Lock, Sparkles, UploadCloud, Wand2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export type NewModuleMethod = 'dna' | 'wizard' | 'upload'

type NewModuleMethodModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectMethod: (method: NewModuleMethod) => void
  dnaFromProfilePathLocked: boolean
  dnaLoading?: boolean
  dnaOverallPercent?: number | null
}

const optionBase = cn(
  'group flex min-h-0 min-w-0 flex-col rounded-[14px] border border-[#32343A] bg-[#232326] p-5 text-left transition-[border-color,box-shadow,background-color] duration-200 sm:p-6',
  'hover:border-[#5B93FF]/50 hover:bg-[color-mix(in_oklab,#5B93FF_12%,#232326)] hover:shadow-[0_8px_28px_-8px_rgba(55,114,255,0.14)]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab\,var(--blue)_30%\,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
)

export function NewModuleMethodModal({
  open,
  onOpenChange,
  onSelectMethod,
  dnaFromProfilePathLocked,
  dnaLoading,
  dnaOverallPercent,
}: NewModuleMethodModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        overlayClassName={cn(
          /* Stronger blur + neutral dim — blur runs whenever the browser supports backdrop-filter */
          'bg-[color:color-mix(in_oklab\,var(--bg)_46%,transparent)]',
          'backdrop-blur-xl backdrop-saturate-[0.9]',
          'supports-backdrop-filter:bg-[color:color-mix(in_oklab\,var(--bg)_32%,transparent)]',
        )}
        className={cn(
          'max-h-[min(90vh,calc(100%-2rem))] w-[min(1120px,calc(100vw-2rem))] max-w-none gap-0 overflow-hidden p-0 sm:max-w-none',
          /* Kill shadcn default ring-foreground/10 (reads blue in dark) — single neutral hairline only */
          'rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-[0_28px_72px_-14px_rgba(0,0,0,0.55)] ring-0 outline-none focus:outline-none focus-visible:ring-0 sm:rounded-2xl',
          /* Close control: Radix renders it as last direct child button */
          '[&>button]:right-4 [&>button]:top-4 [&>button]:size-9 [&>button]:rounded-full [&>button]:border [&>button]:border-[color:var(--line)] [&>button]:bg-[color:var(--s2)] [&>button]:text-[color:var(--t2)] [&>button]:shadow-none hover:[&>button]:border-[color:var(--line2)] hover:[&>button]:bg-[color:var(--s3)] hover:[&>button]:text-[color:var(--t1)]',
        )}
      >
        <DialogHeader className="space-y-0 border-b border-[color:var(--line)] bg-[color:var(--s2)] px-6 pb-6 pt-7 sm:px-8 sm:pb-7 sm:pt-8">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">New lesson</p>
          <DialogTitle className="mt-3 text-left font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.35rem] sm:leading-snug">
            How do you want to create it?
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-[52ch] text-left text-sn-sm leading-relaxed text-[color:var(--t2)] sm:text-sn-base">
            Choose a path. You can go back anytime — nothing is saved until you finish a flow.
          </DialogDescription>
        </DialogHeader>

        <div className="bg-[color:var(--s2)] px-6 py-7 sm:px-8 sm:py-8">
          <div
            className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5 lg:gap-6"
            aria-label="Module creation methods"
          >
            {dnaFromProfilePathLocked ? (
              <div
                className={cn(optionBase, 'cursor-not-allowed opacity-[0.72]')}
                aria-disabled
                aria-label="From Company Information — unavailable until profile health reaches 40 percent"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#32343A] bg-[#1C1D21] text-[#8E97A3]">
                  {dnaLoading ? (
                    <Sparkles className="size-5 opacity-50" strokeWidth={1.75} aria-hidden />
                  ) : (
                    <Lock className="size-5" strokeWidth={1.75} aria-hidden />
                  )}
                </span>
                <span className="mt-3 text-sn-base font-semibold tracking-tight text-white sm:text-base">
                  From Company Information
                </span>
                <span className="mt-2.5 flex-1 text-sn-sm leading-relaxed text-[#C4CBD4] sm:text-sn-base">
                  {dnaLoading
                    ? 'Checking your Company Information health…'
                    : `Requires overall DNA health ≥ 40%.${typeof dnaOverallPercent === 'number' ? ` Yours is ${dnaOverallPercent}%.` : ''} Use Hatch or Upload, or `}
                  {!dnaLoading ? (
                    <Link href="/companydna" className="font-medium text-[#3772FF] underline decoration-[#3772FF]/35 underline-offset-2">
                      open Company Information
                    </Link>
                  ) : null}
                  {!dnaLoading ? '.' : null}
                </span>
              </div>
            ) : (
              <button type="button" className={optionBase} onClick={() => onSelectMethod('dna')}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#32343A] bg-[#1C1D21] text-[#3772FF] transition-colors group-hover:border-[#5B93FF]/40 group-hover:bg-[color-mix(in_oklab,#5B93FF_18%,#1C1D21)]">
                  <Sparkles className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="mt-3 text-sn-base font-semibold tracking-tight text-white sm:text-base">
                  From Company Information
                </span>
                <span className="mt-2.5 flex-1 text-sn-sm leading-relaxed text-[#C4CBD4] sm:text-sn-base">
                  Uses your company profile — audience and skills so lessons match how your team sells.
                </span>
                <span className="mt-5 text-sn-xs font-medium text-[#3772FF]">Continue →</span>
              </button>
            )}

            <button type="button" className={optionBase} onClick={() => onSelectMethod('wizard')}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#32343A] bg-[#1C1D21] text-[#3772FF] transition-colors group-hover:border-[#5B93FF]/40 group-hover:bg-[color-mix(in_oklab,#5B93FF_18%,#1C1D21)]">
                <Wand2 className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="mt-3 text-sn-base font-semibold tracking-tight text-white sm:text-base">Hatch</span>
              <span className="mt-2.5 flex-1 text-sn-sm leading-relaxed text-[#C4CBD4] sm:text-sn-base">
                Guided questions — tailored module without uploading files first.
              </span>
              <span className="mt-5 text-sn-xs font-medium text-[#3772FF]">Continue →</span>
            </button>

            <button type="button" className={optionBase} onClick={() => onSelectMethod('upload')}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#32343A] bg-[#1C1D21] text-[#3772FF] transition-colors group-hover:border-[#5B93FF]/40 group-hover:bg-[color-mix(in_oklab,#5B93FF_18%,#1C1D21)]">
                <UploadCloud className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="mt-3 text-sn-base font-semibold tracking-tight text-white sm:text-base">
                Upload or build manually
              </span>
              <span className="mt-2.5 flex-1 text-sn-sm leading-relaxed text-[#C4CBD4] sm:text-sn-base">
                Bring a file or paste content — or start blank with Hatch suggestions along the way.
              </span>
              <span className="mt-5 text-sn-xs font-medium text-[#3772FF]">Continue →</span>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
