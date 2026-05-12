'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { LayoutGrid, Menu, Search, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions'

const NAV = [
  { href: '/workspace', label: 'Workspace' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/team', label: 'Team' },
  { href: '/companydna', label: 'Company DNA' },
  { href: '/library', label: 'Module library' },
]

function initialsFromEmail(email: string | undefined): string {
  if (!email) return 'SN'
  const part = email.split('@')[0] || 'SN'
  return part.slice(0, 2).toUpperCase()
}

export type CompanyDnaInnerToolbarProps = {
  className?: string
  companyName?: string
}

export function CompanyDnaInnerToolbar({ className, companyName }: CompanyDnaInnerToolbarProps) {
  const user = useAuthStore((s) => s.user)
  const [mobileOpen, setMobileOpen] = useState(false)
  const avatarUrl =
    (user?.user_metadata as { avatar_url?: string } | undefined)?.avatar_url ||
    (user?.user_metadata as { picture?: string } | undefined)?.picture

  return (
    <>
      <a
        href="#company-dna-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[#3B82F6] focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header
        className={cn(
          'mb-6 flex flex-col gap-4 border-b border-[color:var(--line)] pb-5 sm:flex-row sm:items-center sm:justify-between',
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
            <h1 className="truncate text-[20px] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[22px]">
              Company DNA
            </h1>
            {companyName ? (
              <p className="truncate text-[13px] text-slate-400">{companyName}</p>
            ) : null}
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-nowrap">
          <div className="relative hidden min-w-0 flex-1 md:block md:max-w-[280px] lg:max-w-[360px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
              aria-hidden
            />
            <label htmlFor="company-dna-search" className="sr-only">
              Search workspace
            </label>
            <input
              id="company-dna-search"
              type="search"
              placeholder="Search workspace…"
              className="h-11 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-2 pl-10 pr-3 text-[13px] text-[color:var(--t1)] placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            />
          </div>
          <GlobalChromeActions />
          <div
            className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]"
            title={user?.email ?? 'Account'}
          >
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt=""
                width={44}
                height={44}
                className="size-full object-cover"
                unoptimized
              />
            ) : (
              <span className="flex size-full items-center justify-center text-[12px] font-bold text-[color:var(--t1)]">
                {initialsFromEmail(user?.email)}
              </span>
            )}
          </div>
        </div>
      </header>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent className="left-4 right-4 top-4 max-w-none translate-x-0 translate-y-0 gap-0 rounded-xl border border-[color:var(--line2)] bg-[#121316] p-0 sm:left-auto sm:right-auto sm:top-[10vh] sm:max-w-md sm:translate-x-[-50%]">
          <DialogHeader className="flex flex-row items-center justify-between border-b border-[color:var(--line)] px-4 py-3">
            <DialogTitle className="text-[15px] font-semibold">Navigate</DialogTitle>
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
                className="flex min-h-12 items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3B82F6]/40"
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
