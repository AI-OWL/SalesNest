'use client'

import '@/styles/obsidian-cosmos.css'
import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion'
import {
  Apple,
  AtSign,
  ChevronLeft,
  Github,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react'
import { useAuthStore, isLocalMode } from '@/store/authStore'
import { formatAuthErrorForUser } from '@/lib/auth/formatAuthErrorForUser'
import { useHatchAdminStore } from '@/store/hatchAdminStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire, loadModuleSuggestions } from '@/lib/companyDnaQuery'
import {
  prefetchAnalyticsOverview,
  prefetchAnalyticsSearchableMembers,
} from '@/lib/analytics/analyticsQuery'
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthLoginLeft3dTestimonials } from '@/components/ui/auth-login-left-3d'
import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton'
import { SalesNestLogo } from '@/components/layout/SalesNestLogo'
import { useLoginSplashStore } from '@/store/loginSplashStore'
import { isInviteSwitchLogin, isInviteAcceptLogin, loginHintFromSearchParams } from '@/lib/auth/inviteAuth'
import {
  pendingInviteBlockFromRedirect,
  resolvePendingInviteLoginBlock,
  type PendingInviteLoginBlock,
} from '@/lib/auth/pendingInviteLoginGate'
import { clearInviteAcceptStarted } from '@/lib/auth/inviteAuth'
import { InviteAcceptBeforeLoginScreen } from '@/features/invitations/components/InviteAcceptBeforeLoginScreen'
import { cn } from '@/lib/utils'

/**
 * Subtle animated curves for auth / marketing panels — calm, professional.
 * Respects `prefers-reduced-motion` (static strokes).
 */
export function AuthFloatingPaths({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion()

  const paths = React.useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        d: `M-${380 - i * 5 * 1} -${189 + i * 6}C-${380 - i * 5 * 1} -${189 + i * 6} -${312 - i * 5 * 1} ${216 - i * 6} ${
          152 - i * 5 * 1
        } ${343 - i * 6}C${616 - i * 5 * 1} ${470 - i * 6} ${684 - i * 5 * 1} ${875 - i * 6} ${684 - i * 5 * 1} ${
          875 - i * 6
        }`,
        width: 0.35 + i * 0.04,
        duration: 16 + (i % 8) * 2.5,
      })),
    [],
  )

  return (
    <div className={cn('pointer-events-none absolute inset-0', className)}>
      <svg
        className="h-full w-full text-[color:color-mix(in_oklab,var(--brand)_42%,transparent)] dark:text-teal-300/20"
        viewBox="0 0 696 316"
        fill="none"
        aria-hidden
      >
        <title>Background</title>
        {paths.map((path) => (
          <motion.path
            key={path.id}
            d={path.d}
            stroke="currentColor"
            strokeWidth={path.width}
            strokeOpacity={0.06 + path.id * 0.012}
            initial={reduceMotion ? { pathLength: 1, opacity: 0.12 } : { pathLength: 0.2, opacity: 0.2 }}
            animate={
              reduceMotion
                ? { pathLength: 1, opacity: 0.1 }
                : {
                    pathLength: [0.15, 1, 0.15],
                    opacity: [0.12, 0.28, 0.12],
                  }
            }
            transition={{
              duration: path.duration,
              repeat: reduceMotion ? 0 : Infinity,
              ease: 'linear',
            }}
          />
        ))}
      </svg>
    </div>
  )
}

export function AuthEmailSeparator({ label = 'or use work email' }: { label?: string }) {
  return (
    <div className="flex w-full items-center gap-3 py-1">
      <div className="h-px flex-1 bg-[color:var(--border)]" />
      <span className="shrink-0 text-xs font-medium text-[color:var(--text-40)]">{label}</span>
      <div className="h-px flex-1 bg-[color:var(--border)]" />
    </div>
  )
}

export function AuthGoogleGlyph(props: React.ComponentProps<'svg'>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

function AuthPageSeparator() {
  return (
    <div className="flex w-full items-center justify-center gap-2 py-0.5">
      <div className="h-px flex-1 bg-[color:var(--border)]" />
      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-[color:var(--text-40)]">or</span>
      <div className="h-px flex-1 bg-[color:var(--border)]" />
    </div>
  )
}

function AuthAlert({ variant, children }: { variant: 'warn' | 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <div
      role={variant === 'ok' ? 'status' : undefined}
      className={cn(
        'rounded-md border px-2.5 py-1.5 text-[11px] leading-snug',
        variant === 'warn' && 'border-amber-500/35 bg-amber-500/10 text-amber-50',
        variant === 'ok' && 'border-teal-500/30 bg-teal-500/10 text-teal-50',
        variant === 'error' && 'border-red-500/35 bg-red-500/10 text-red-50',
      )}
    >
      {children}
    </div>
  )
}

/**
 * SalesNest auth shell: split layout, 3D testimonial marquees on desktop, compact form.
 * Replaces legacy obsidian login visuals while preserving Supabase / local auth behavior.
 */
export function AuthPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get('redirect')
  const message = searchParams.get('message')
  const inviteSwitch = isInviteSwitchLogin(searchParams)
  const inviteAccept = isInviteAcceptLogin(searchParams)
  const loginHint = loginHintFromSearchParams(searchParams)
  const showLoginSplash = useLoginSplashStore((s) => s.show)
  const hideLoginSplash = useLoginSplashStore((s) => s.hide)
  const { signIn, signInWithGoogle, beginCredentialLogin, fetchProfile, signOut, initialize, initialized } = useAuthStore()
  const [loginSurfaceReady, setLoginSurfaceReady] = React.useState(isLocalMode)
  const { fetchEnhancedDashboard } = useHatchAdminStore()
  const queryClient = useQueryClient()

  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [pendingInviteBlock, setPendingInviteBlock] = React.useState<PendingInviteLoginBlock | null>(
    () => pendingInviteBlockFromRedirect(redirectTo),
  )
  const [loginEmail, setLoginEmail] = React.useState('')
  const [loginPassword, setLoginPassword] = React.useState('')
  const [googleLoading, setGoogleLoading] = React.useState(false)
  const [showPw, setShowPw] = React.useState(false)
  const [authOriginMismatch, setAuthOriginMismatch] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!initialized) {
      void initialize()
    }
  }, [initialized, initialize])

  React.useEffect(() => {
    setPendingInviteBlock(pendingInviteBlockFromRedirect(redirectTo))
  }, [redirectTo])

  React.useEffect(() => {
    if (!initialized) return
    const user = useAuthStore.getState().user
    if (!user) return

    let cancelled = false
    void (async () => {
      await fetchProfile({ force: true })
      if (cancelled) return
      const st = useAuthStore.getState()
      const block = await resolvePendingInviteLoginBlock(redirectTo, st.profile?.organization_id ?? null)
      if (!block) return
      hideLoginSplash()
      clearInviteAcceptStarted()
      await signOut(undefined, { global: true })
      if (!cancelled) setPendingInviteBlock(block)
    })()

    return () => {
      cancelled = true
    }
  }, [initialized, redirectTo, fetchProfile, signOut, hideLoginSplash])

  React.useEffect(() => {
    if (pendingInviteBlock) hideLoginSplash()
  }, [pendingInviteBlock, hideLoginSplash])

  React.useEffect(() => {
    hideLoginSplash()
  }, [hideLoginSplash])

  React.useEffect(() => {
    if (isLocalMode) {
      setLoginSurfaceReady(true)
      return
    }

    let cancelled = false
    void (async () => {
      setLoginSurfaceReady(false)
      try {
        await Promise.race([
          beginCredentialLogin({ revokeRemoteSession: inviteSwitch }),
          new Promise<void>((_, reject) =>
            window.setTimeout(() => reject(new Error('login_prep_timeout')), 5000),
          ),
        ])
      } catch {
        /* still show the form — stale session cleanup is best-effort */
      } finally {
        if (!cancelled) setLoginSurfaceReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [beginCredentialLogin, inviteSwitch])

  React.useEffect(() => {
    if (loginHint) setLoginEmail(loginHint)
  }, [loginHint])

  React.useEffect(() => {
    if (isLocalMode) return
    const configured =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '').trim() ||
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '').trim()
    const live = window.location.origin
    const h = window.location.hostname
    const dockerLikeHost =
      /^[0-9a-f]{12}$/i.test(h) || (/^[0-9a-f]{8,16}$/i.test(h) && !h.includes('.'))

    if (dockerLikeHost && !configured) {
      setAuthOriginMismatch(
        `You opened this app using an internal Docker hostname (“${h}”), which the browser cannot use for Google login. ` +
          `Open your real public URL in the address bar (for example https://salesnest.org/auth/login), not the container host. ` +
          `Also redeploy the frontend so the image is built with GitHub Variables FRONTEND_PUBLIC_URL and API_PUBLIC_URL set to that same public URL.`,
      )
      return
    }

    if (!configured) return
    if (configured !== live) {
      setAuthOriginMismatch(
        `This deployment was built for “${configured}”, but you are on “${live}”. ` +
          `OAuth often ends on the wrong domain (bad_oauth_state). Fix: set GitHub variable FRONTEND_PUBLIC_URL to your real URL (e.g. ${live}), redeploy the frontend, ` +
          `and in Supabase → Authentication → URL Configuration set Site URL to ${live} and add Redirect URL ${live}/**.`,
      )
    }
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loginSurfaceReady) return
    setLoading(true)
    setError(null)
    try {
      const { error: err } = await signIn(loginEmail, loginPassword)
      if (err) {
        setError(formatAuthErrorForUser(err, 'Could not sign in. Please try again.'))
        return
      }

      queryClient.clear()

      void fetchEnhancedDashboard()

      const loginRole = useAuthStore.getState().role
      if (loginRole === 'admin') {
        void prefetchAnalyticsOverview(queryClient, DEFAULT_ANALYTICS_DATE_RANGE)
        void prefetchAnalyticsSearchableMembers(queryClient)
      }

      void queryClient
        .prefetchQuery({
          queryKey: companyDnaQueryKeys.workspace,
          queryFn: loadCompanyDnaWire,
          staleTime: companyDnaStaleMs,
        })
        .then(() =>
          queryClient.prefetchQuery({
            queryKey: companyDnaQueryKeys.suggestions,
            queryFn: loadModuleSuggestions,
            staleTime: companyDnaStaleMs,
          }),
        )

      await fetchProfile({ force: true })

      const st = useAuthStore.getState()
      const block = await resolvePendingInviteLoginBlock(redirectTo, st.profile?.organization_id ?? null)
      if (block) {
        hideLoginSplash()
        clearInviteAcceptStarted()
        await signOut(undefined, { global: true })
        setPendingInviteBlock(block)
        return
      }

      const roleHome = defaultAppHomeForRole(st.role)
      const next = resolvePostAuthOnboardingHref({
        redirectFromQuery: redirectTo,
        profile: st.profile,
        user: st.user,
        defaultHomeForRole: roleHome,
        role: st.role,
      })

      showLoginSplash()
      await new Promise<void>((resolve) => window.setTimeout(resolve, 700))
      router.replace(next)
    } catch (err) {
      hideLoginSplash()
      setError(err instanceof Error ? err.message : 'Sign in failed')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    if (!loginSurfaceReady) return
    if (pendingInviteBlock) return
    if (redirectTo && pendingInviteBlockFromRedirect(redirectTo)) {
      setPendingInviteBlock(pendingInviteBlockFromRedirect(redirectTo))
      return
    }
    setGoogleLoading(true)
    setError(null)
    try {
      const { error: err } = await signInWithGoogle(redirectTo || undefined, loginHint ?? undefined)
      if (err) {
        setError(formatAuthErrorForUser(err, 'Could not sign in with Google. Please try again.'))
      }
    } finally {
      setGoogleLoading(false)
    }
  }

  if (pendingInviteBlock) {
    return (
      <InviteAcceptBeforeLoginScreen
        inviteToken={pendingInviteBlock.inviteToken}
        organizationName={pendingInviteBlock.organizationName}
        inviteEmail={pendingInviteBlock.inviteEmail}
      />
    )
  }

  return (
    <>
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
              <p className="font-mono text-[11px] font-semibold text-[color:var(--text-subhead)]">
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
              <Link href="/">
                <ChevronLeft className="size-4" aria-hidden />
                Home
              </Link>
            </Button>
          </div>

          <div className="absolute right-3 top-3 z-20 sm:right-4 sm:top-4">
            <ThemeToggleButton />
          </div>

          <div className="mx-auto flex min-h-0 w-full max-w-[380px] flex-col justify-center gap-3 pt-10 sm:pt-8 lg:pt-0">
            <div className="flex items-center lg:hidden">
              <SalesNestLogo variant="full" className="text-base sm:text-lg" />
            </div>

            <div className="space-y-0.5">
              <h1 className="font-display text-xl font-bold tracking-tight text-[color:var(--text)] sm:text-2xl">
                {inviteAccept || inviteSwitch ? 'Sign in to accept invite' : 'Sign in'}
              </h1>
              <p className="text-xs leading-snug text-[color:var(--text-subhead)] sm:text-sm">
                {inviteAccept || inviteSwitch
                  ? 'Use the email address that received the invitation, then continue setup.'
                  : 'Use your work email and password, or continue with Google.'}
              </p>
            </div>

            <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
              {isLocalMode && <AuthAlert variant="warn">Local dev: email and password only.</AuthAlert>}
              {message && !inviteAccept && !inviteSwitch ? <AuthAlert variant="ok">{message}</AuthAlert> : null}
              {searchParams.get('error') ? (
                <AuthAlert variant="error">
                  {formatAuthErrorForUser(searchParams.get('error'), 'Sign-in did not complete. Please try again.')}
                </AuthAlert>
              ) : null}
              {authOriginMismatch ? <AuthAlert variant="warn">{authOriginMismatch}</AuthAlert> : null}
              {error ? <AuthAlert variant="error">{error}</AuthAlert> : null}

              {!isLocalMode ? (
                <div className="space-y-2">
                  <Button
                    type="button"
                    size="lg"
                    variant={inviteAccept || inviteSwitch ? 'gradient' : 'outline'}
                    className={cn(
                      'h-10 w-full text-sm font-semibold shadow-none',
                      !inviteAccept &&
                        !inviteSwitch &&
                        'border border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--text)] hover:border-[color:var(--border-hover)] hover:bg-[color:var(--bg4)] hover:text-[color:var(--text)] hover:shadow-none',
                    )}
                    onClick={handleGoogle}
                    disabled={googleLoading || loading || !loginSurfaceReady}
                  >
                    {googleLoading ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : (
                      <>
                        <AuthGoogleGlyph className="me-2 size-4" />
                        {inviteAccept || inviteSwitch ? 'Choose Google account' : 'Continue with Google'}
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    className="h-10 w-full border border-[color:var(--border)] bg-[color:var(--bg3)] text-sm text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] hover:bg-[color:var(--bg4)] hover:text-[color:var(--text)]"
                    disabled
                  >
                    <Apple className="me-2 size-4 opacity-60" aria-hidden />
                    Continue with Apple
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    className="h-10 w-full border border-[color:var(--border)] bg-[color:var(--bg3)] text-sm text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] hover:bg-[color:var(--bg4)] hover:text-[color:var(--text)]"
                    disabled
                  >
                    <Github className="me-2 size-4 opacity-60" aria-hidden />
                    Continue with GitHub
                  </Button>
                </div>
              ) : null}

              {!isLocalMode ? <AuthPageSeparator /> : null}

              <form onSubmit={handleLogin} className="space-y-2">
                <p className="text-start text-[11px] text-[color:var(--text-subhead)]">Work email and password</p>
                <div className="relative">
                  <Input
                    id="auth-email"
                    placeholder="name@company.com"
                    className="peer h-10 border-[color:var(--border)] bg-[color:var(--bg3)] ps-9 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] focus-visible:border-[color:var(--brand)] focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_22%,transparent)] focus-visible:ring-offset-0"
                    type="email"
                    autoComplete="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    disabled={loading || !loginSurfaceReady}
                  />
                  <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center justify-center ps-3 text-[color:var(--text-40)] peer-disabled:opacity-50">
                    <AtSign className="size-4" aria-hidden />
                  </div>
                </div>
                <div className="relative">
                  <Input
                    id="auth-password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={loading || !loginSurfaceReady}
                    placeholder="Password"
                    className="h-10 border-[color:var(--border)] bg-[color:var(--bg3)] pr-10 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] focus-visible:border-[color:var(--brand)] focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_22%,transparent)] focus-visible:ring-offset-0"
                  />
                  <button
                    type="button"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--text-40)] hover:bg-[color:var(--border)] hover:text-[color:var(--text)]"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw((v) => !v)}
                  >
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <div className="flex items-center justify-end">
                  <Link
                    href="/auth/forgot-password"
                    className="text-[11px] font-medium text-[color:var(--brand)] hover:text-[color:var(--brand-hover)] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95"
                  disabled={loading || !loginSurfaceReady}
                >
                  {loading || !loginSurfaceReady ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    'Sign in'
                  )}
                </Button>
              </form>

              <p className="text-center text-[10px] leading-snug text-[color:var(--text-40)]">
                By continuing you agree to our{' '}
                <a
                  href="mailto:info@salesnest.org?subject=Terms%20of%20Service"
                  className="text-[color:var(--brand)] underline underline-offset-2 hover:text-[color:var(--brand-hover)]"
                >
                  Terms
                </a>{' '}
                and{' '}
                <a
                  href="mailto:info@salesnest.org?subject=Privacy%20Policy"
                  className="text-[color:var(--brand)] underline underline-offset-2 hover:text-[color:var(--brand-hover)]"
                >
                  Privacy Policy
                </a>
                .
              </p>
            </div>
          </div>
        </div>
        </main>
      </div>
    </>
  )
}
