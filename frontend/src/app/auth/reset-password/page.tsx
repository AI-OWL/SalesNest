'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CheckCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useAuthStore, isLocalMode } from '@/store/authStore'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthAlert, AuthShellLayout } from '@/components/ui/auth-shell-layout'

function normalizePasswordInput(password: string): string {
  return password.trim()
}

const inputCls =
  'h-10 border-[color:var(--border)] bg-[color:var(--bg3)] text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] focus-visible:border-[color:var(--brand)] focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_22%,transparent)] focus-visible:ring-offset-0'

function ResetPasswordContent() {
  const searchParams = useSearchParams()
  const { updatePassword, signOut, initialize, initialized } = useAuthStore()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)
  const [checking, setChecking] = useState(true)
  const [exchangeError, setExchangeError] = useState<string | null>(null)
  const hasExchanged = useRef(false)

  useEffect(() => {
    if (isLocalMode) {
      setChecking(false)
      return
    }

    const code = searchParams.get('code')
    const tokenHash = searchParams.get('token_hash')
    const type = searchParams.get('type')

    const run = async () => {
      if (!initialized) {
        await initialize()
        return
      }

      if (tokenHash && type === 'recovery' && !hasExchanged.current) {
        hasExchanged.current = true
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          type: 'recovery',
          token_hash: tokenHash,
        })
        if (verifyErr) {
          setExchangeError(verifyErr.message || 'This reset link is invalid or has expired.')
          setChecking(false)
          return
        }
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (session) {
          useAuthStore.setState({
            session,
            user: session.user,
            loading: false,
            initialized: true,
          })
        }
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname)
        }
        setSessionReady(true)
        setChecking(false)
        return
      }

      if (code && type === 'recovery' && !hasExchanged.current) {
        hasExchanged.current = true
        const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code)
        if (exchangeErr) {
          setExchangeError(exchangeErr.message || 'This reset link is invalid or has expired.')
          setChecking(false)
          return
        }
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (session) {
          useAuthStore.setState({
            session,
            user: session.user,
            loading: false,
            initialized: true,
          })
        }
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname)
        }
        setSessionReady(true)
        setChecking(false)
        return
      }

      for (let attempt = 0; attempt < 12; attempt += 1) {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (session?.user) {
          setSessionReady(true)
          setChecking(false)
          return
        }
        await new Promise((resolve) => window.setTimeout(resolve, 150))
      }

      setChecking(false)
    }

    void run()
  }, [initialized, initialize, searchParams])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const next = normalizePasswordInput(password)
    const confirm = normalizePasswordInput(confirmPassword)

    if (next !== confirm) {
      setError('Passwords do not match')
      return
    }

    if (next.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    setLoading(true)

    const { error: updateError } = await updatePassword(next)

    if (updateError) {
      setError(updateError.message || 'Failed to update password')
      setLoading(false)
    } else {
      setSuccess(true)
      setLoading(false)
      await signOut('/auth/login?message=Password+updated+successfully.+Sign+in+with+your+new+password.')
    }
  }

  return (
    <AuthShellLayout>
      <div className="space-y-0.5">
        <h1 className="font-display text-xl font-bold tracking-tight text-[color:var(--text)] sm:text-2xl">
          Set new password
        </h1>
        <p className="text-xs leading-snug text-[color:var(--text-subhead)] sm:text-sm">
          Choose a strong password with at least 8 characters.
        </p>
      </div>

      <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
        {isLocalMode ? (
          <AuthAlert variant="warn">Password reset is not available in local development mode.</AuthAlert>
        ) : null}

        {checking ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="size-6 animate-spin text-[color:var(--text-40)]" aria-hidden />
          </div>
        ) : !sessionReady && !isLocalMode ? (
          <div className="space-y-2">
            <AuthAlert variant="error">
              {exchangeError || 'No active session found. The reset link may have expired.'}
            </AuthAlert>
            <Button
              type="button"
              size="lg"
              className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95"
              asChild
            >
              <Link href="/auth/forgot-password">Request a new reset link</Link>
            </Button>
          </div>
        ) : success ? (
          <div className="space-y-3 text-center">
            <div className="flex justify-center py-1">
              <div className="flex size-12 items-center justify-center rounded-full border border-teal-500/30 bg-teal-500/10">
                <CheckCircle className="size-5 text-teal-600 dark:text-teal-300" aria-hidden />
              </div>
            </div>
            <AuthAlert variant="ok">Your password has been updated. Redirecting to login…</AuthAlert>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-2">
            <p className="text-start text-[11px] text-[color:var(--text-subhead)]">New password</p>
            <div className="relative">
              <Input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading || isLocalMode}
                minLength={8}
                className={cnInputWithToggle}
              />
              <button
                type="button"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--text-40)] hover:bg-[color:var(--border)] hover:text-[color:var(--text)]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p className="text-[10px] text-[color:var(--text-40)]">At least 8 characters</p>

            <p className="pt-0.5 text-start text-[11px] text-[color:var(--text-subhead)]">Confirm password</p>
            <div className="relative">
              <Input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                placeholder="Confirm password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading || isLocalMode}
                minLength={8}
                className={cnInputWithToggle}
              />
              <button
                type="button"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--text-40)] hover:bg-[color:var(--border)] hover:text-[color:var(--text)]"
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
                onClick={() => setShowConfirm((v) => !v)}
              >
                {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>

            {error ? <AuthAlert variant="error">{error}</AuthAlert> : null}

            <Button
              type="submit"
              size="lg"
              className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95"
              disabled={loading || isLocalMode}
            >
              {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : 'Update password'}
            </Button>
          </form>
        )}
      </div>
    </AuthShellLayout>
  )
}

const cnInputWithToggle = `${inputCls} pr-10`

function ResetPasswordFallback() {
  return (
    <AuthShellLayout>
      <div className="flex items-center justify-center py-12">
        <Loader2 className="size-6 animate-spin text-[color:var(--text-40)]" aria-hidden />
      </div>
    </AuthShellLayout>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetPasswordFallback />}>
      <ResetPasswordContent />
    </Suspense>
  )
}
