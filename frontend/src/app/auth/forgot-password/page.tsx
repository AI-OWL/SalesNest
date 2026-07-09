'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AtSign, Loader2, Mail } from 'lucide-react'
import { useAuthStore, isLocalMode } from '@/store/authStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthAlert, AuthShellLayout } from '@/components/ui/auth-shell-layout'

export default function ForgotPasswordPage() {
  const { resetPasswordForEmail, checkEmailExists } = useAuthStore()

  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [noAccountWithEmail, setNoAccountWithEmail] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setNoAccountWithEmail(false)

    const emailTrimmed = email.trim()
    const exists = await checkEmailExists(emailTrimmed)

    if (!exists) {
      setNoAccountWithEmail(true)
      setLoading(false)
      return
    }

    const { error: resetError } = await resetPasswordForEmail(emailTrimmed)

    if (resetError) {
      setError(resetError.message || 'Failed to send reset email')
      setLoading(false)
    } else {
      setSuccess(true)
      setLoading(false)
    }
  }

  return (
    <AuthShellLayout>
      <div className="space-y-0.5">
        <h1 className="font-display text-xl font-bold tracking-tight text-[color:var(--text)] sm:text-2xl">
          Reset your password
        </h1>
        <p className="text-xs leading-snug text-[color:var(--text-subhead)] sm:text-sm">
          {success
            ? 'Check your inbox for a reset link from SalesNest.'
            : "Enter your work email and we'll send you a reset link."}
        </p>
      </div>

      <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
        {isLocalMode ? (
          <AuthAlert variant="warn">Password reset is not available in local development mode.</AuthAlert>
        ) : null}

        {success ? (
          <div className="space-y-3">
            <div className="flex justify-center py-1">
              <div className="flex size-12 items-center justify-center rounded-full border border-teal-500/30 bg-teal-500/10">
                <Mail className="size-5 text-teal-600 dark:text-teal-300" aria-hidden />
              </div>
            </div>
            <AuthAlert variant="ok">
              We sent a password reset link to <strong>{email}</strong>. Check your inbox and click the link to set a
              new password.
            </AuthAlert>
            <Button
              type="button"
              size="lg"
              className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95"
              asChild
            >
              <Link href="/auth/login">Back to login</Link>
            </Button>
          </div>
        ) : noAccountWithEmail ? (
          <div className="space-y-2">
            <AuthAlert variant="error">
              There is no account associated with <strong>{email}</strong>. Ask your admin for an invite or try another
              email.
            </AuthAlert>
            <Button
              type="button"
              size="lg"
              className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95"
              asChild
            >
              <Link href="/auth/login">Back to login</Link>
            </Button>
            <button
              type="button"
              onClick={() => setNoAccountWithEmail(false)}
              className="w-full text-center text-[11px] font-medium text-[color:var(--brand)] hover:text-[color:var(--brand-hover)] hover:underline"
            >
              Try another email
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-2">
            <p className="text-start text-[11px] text-[color:var(--text-subhead)]">Work email</p>
            <div className="relative">
              <Input
                id="reset-email"
                type="email"
                placeholder="name@company.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading || isLocalMode}
                className="peer h-10 border-[color:var(--border)] bg-[color:var(--bg3)] ps-9 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] focus-visible:border-[color:var(--brand)] focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_22%,transparent)] focus-visible:ring-offset-0"
              />
              <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center justify-center ps-3 text-[color:var(--text-40)] peer-disabled:opacity-50">
                <AtSign className="size-4" aria-hidden />
              </div>
            </div>

            {error ? <AuthAlert variant="error">{error}</AuthAlert> : null}

            <Button
              type="submit"
              size="lg"
              className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95"
              disabled={loading || isLocalMode}
            >
              {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : 'Send reset link'}
            </Button>
          </form>
        )}

        {!success ? (
          <p className="text-center text-[10px] leading-snug text-[color:var(--text-40)]">
            Remember your password?{' '}
            <Link
              href="/auth/login"
              className="text-[color:var(--brand)] underline underline-offset-2 hover:text-[color:var(--brand-hover)]"
            >
              Sign in
            </Link>
          </p>
        ) : null}
      </div>
    </AuthShellLayout>
  )
}
