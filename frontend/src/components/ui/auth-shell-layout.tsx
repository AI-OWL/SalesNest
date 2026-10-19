'use client'

import * as React from 'react'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AuthLoginLeft3dTestimonials } from '@/components/ui/auth-login-left-3d'
import { SalesNestLogo } from '@/components/layout/SalesNestLogo'
import { cn } from '@/lib/utils'

/** Email/password on auth — white field + light slate border (see `.sn-auth-input` in obsidian-cosmos.css). */
export const authFieldInputClassName = cn('sn-auth-input h-10 text-sm')

const authFieldInputBaseClassName =
  'w-full min-w-0 px-2.5 py-1 outline-none transition-[border-color,box-shadow] duration-150'

/** Native input — avoids shadcn `Input` `dark:bg-input/*` overriding auth styling. */
export function AuthFieldInput({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(authFieldInputBaseClassName, authFieldInputClassName, className)}
      {...props}
    />
  )
}

export function AuthAlert({ variant, children }: { variant: 'warn' | 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <div
      role={variant === 'ok' ? 'status' : undefined}
      className={cn(
        'rounded-md border px-2.5 py-1.5 text-sn-xs leading-snug',
        variant === 'warn' && 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100',
        variant === 'ok' && 'border-teal-500/30 bg-teal-500/10 text-teal-900 dark:text-teal-100',
        variant === 'error' && 'border-red-500/35 bg-red-500/10 text-red-800 dark:text-red-100',
      )}
    >
      {children}
    </div>
  )
}

interface AuthShellLayoutProps {
  children: React.ReactNode
  /** Extra classes on the centered form column */
  className?: string
}

/**
 * Shared obsidian auth shell — split layout matching the login page.
 */
export function AuthShellLayout({ children, className }: AuthShellLayoutProps) {
  return (
    <div className="obsidian-cosmos sn-auth-shell h-[100dvh] max-h-[100dvh] overflow-hidden">
      <main className="relative grid h-full min-h-0 grid-rows-1 overflow-hidden lg:grid-cols-2">
        <div className="sn-auth-left relative hidden h-full min-h-0 flex-col border-r border-[color:var(--border)] p-8 lg:flex">
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[color:var(--cosmos-base)] via-transparent to-[color:color-mix(in_oklab,var(--cosmos-base)_72%,transparent)]" />
          <div className="relative z-20 flex shrink-0 items-center">
            <SalesNestLogo variant="full" priority className="text-lg sm:text-xl" />
          </div>
          <div className="relative z-[5] min-h-0 flex-1 overflow-hidden">
            <AuthLoginLeft3dTestimonials />
          </div>
          <div className="relative z-20 mt-auto shrink-0 pb-1 pt-4">
            <blockquote className="max-w-md space-y-1.5 text-pretty">
              <p className="text-sm font-medium leading-snug text-[color:var(--text)] lg:text-base">
                &ldquo;Ramp programs finally feel repeatable — managers see readiness without living in spreadsheets.&rdquo;
              </p>
              <p className="font-mono text-sn-xs font-semibold text-[color:var(--text-subhead)]">
                <span className="text-[color:var(--brand)]">Enablement lead</span> · GTM org
              </p>
            </blockquote>
          </div>
        </div>

        <div className="sn-auth-form-surface relative flex min-h-0 flex-col justify-center overflow-hidden p-4 sm:p-5">
          <div className="sn-auth-form-glow pointer-events-none absolute inset-0 -z-10" aria-hidden />

          <div className="absolute left-3 top-3 z-20 sm:left-4 sm:top-4">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-[color:var(--text-40)] hover:text-[color:var(--text)]"
              asChild
            >
              <Link href="/auth/login">
                <ChevronLeft className="size-4" aria-hidden />
                Login
              </Link>
            </Button>
          </div>

          <div
            className={cn(
              'mx-auto flex min-h-0 w-full max-w-[380px] flex-col justify-center gap-3 pt-10 sm:pt-8 lg:pt-0',
              className,
            )}
          >
            <div className="flex items-center lg:hidden">
              <SalesNestLogo variant="full" className="text-base sm:text-lg" />
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
