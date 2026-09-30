'use client'

import { useState } from 'react'
import Link from 'next/link'
import { LayoutGrid, Menu, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/workspace', label: 'Workspace' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/team', label: 'Team' },
  { href: '/companydna', label: 'Company Information' },
  { href: '/library', label: 'Module library' },
]

export type CompanyDnaInnerToolbarProps = {
  className?: string
  companyName?: string
}

export function CompanyDnaInnerToolbar({ className, companyName }: CompanyDnaInnerToolbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <>
      <a
        href="#company-dna-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[#3B82F6] focus:px-4 focus:py-2 focus:text-sn-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header
        className={cn(
          'mb-6 border-b border-[color:var(--line)] pb-5',
          className,
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="flex size-11 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] md:hidden"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sn-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-sn-xl">
              Company Information
            </h1>
            {companyName ? (
              <p className="truncate text-sn-sm text-slate-400">{companyName}</p>
            ) : null}
          </div>
        </div>
      </header>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent className="left-4 right-4 top-4 max-w-none translate-x-0 translate-y-0 gap-0 rounded-xl border border-[color:var(--line2)] bg-[#121316] p-0 sm:left-auto sm:right-auto sm:top-[10vh] sm:max-w-md sm:translate-x-[-50%]">
          <DialogHeader className="flex flex-row items-center justify-between border-b border-[color:var(--line)] px-4 py-3">
            <DialogTitle className="text-sn-base font-semibold">Navigate</DialogTitle>
            <DialogClose asChild>
              <button
                type="button"
                aria-label="Close menu"
                className="rounded-lg p-2 text-slate-400 hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45"
              >
                <X className="size-5" aria-hidden />
              </button>
            </DialogClose>
          </DialogHeader>
          <nav className="flex flex-col p-2" aria-label="Mobile primary">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-12 items-center gap-2 rounded-lg px-3 py-2 text-sn-base font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3B82F6]/40"
              >
                <LayoutGrid className="size-4 text-slate-500" aria-hidden />
                {item.label}
              </Link>
            ))}
          </nav>
        </DialogContent>
      </Dialog>
    </>
  )
}
