'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuthStore, isLocalMode } from '@/store/authStore'
import { Loader2, Eye, EyeOff, ChevronLeft, Sparkles } from 'lucide-react'
import { Cursor } from '@/components/ui/Cursor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthFloatingPaths, AuthEmailSeparator, AuthGoogleGlyph } from '@/components/ui/auth-page'
import { cn } from '@/lib/utils'

function Alert({ variant, children }: { variant: 'warn' | 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <div
      role={variant === 'ok' ? 'status' : undefined}
      className={cn(
        'rounded-xl border px-4 py-3 text-sm leading-relaxed',
        variant === 'warn' && 'border-amber-500/35 bg-amber-500/10 text-amber-50',
        variant === 'ok' && 'border-teal-500/30 bg-teal-500/10 text-teal-50',
        variant === 'error' && 'border-red-500/35 bg-red-500/10 text-red-50',
      )}
    >
      {children}
    </div>
  )
}

export function ObsidianLoginView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get('redirect')
  const message = searchParams.get('message')
  const { signIn, signInWithGoogle, initialize, initialized } = useAuthStore()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [googleLoading, setGoogleLoading] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [authOriginMismatch, setAuthOriginMismatch] = useState<string | null>(null)

  useEffect(() => {
    if (!initialized) initialize()
  }, [initialized, initialize])

  useEffect(() => {
    if (searchParams.get('tab') === 'create') {
      router.replace('/onboarding')
    }
  }, [searchParams, router])

  useEffect(() => {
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
    setLoading(true)
    setError(null)
    const { error: err } = await signIn(loginEmail, loginPassword)
    if (err) {
      setError(err.message || 'Failed to sign in')
      setLoading(false)
    } else {
      try {
        sessionStorage.removeItem('sn-login-anim-played')
      } catch {
        // ignore
      }
      router.push(redirectTo || '/home')
    }
  }

  const handleGoogle = async () => {
    setGoogleLoading(true)
    setError(null)
    try {
      const { error: err } = await signInWithGoogle(redirectTo || undefined)
      if (err) {
        setError(err.message || 'Could not sign in with Google')
      }
    } finally {
      setGoogleLoading(false)
    }
  }

  return (
    <div className="obsidian-cosmos min-h-screen bg-[#0D1117] text-foreground">
      <Cursor />
      <main className="relative min-h-screen lg:grid lg:grid-cols-2 lg:h-[min(100dvh,100vh)] lg:overflow-hidden">
        {/* ── Left: marketing + motion ── */}
        <div className="relative hidden flex-col justify-between border-r border-white/[0.06] bg-[#0a0e14] p-10 lg:flex">
          <div className="pointer-events-none absolute inset-0">
            <AuthFloatingPaths />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0e14] via-[#0a0e14]/80 to-[#0a0e14]/40" />
          </div>

          <Link
            href="/"
            className="relative z-10 inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-slate-200"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Back to home
          </Link>

          <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
            <div className="font-display text-2xl font-extrabold tracking-tight text-white">
              Sales<span className="text-primary">Nest</span>
            </div>
            <h1 className="font-display mt-6 text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-white lg:text-4xl">
              Onboarding that runs itself. <span className="text-primary">You stay in control.</span>
            </h1>
            <p className="mt-5 text-pretty text-sm leading-relaxed text-slate-400 lg:text-[15px]">
              Automated pre-training, go-live modules, and post-training check-ins — so every new hire lands ready
              and leaders spend less time chasing tasks.
            </p>

            <div className="mt-10 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 backdrop-blur-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">Jamie D.</p>
                  <p className="mt-0.5 text-xs text-slate-500">New hire · Week 3</p>
                </div>
                <div className="text-right">
                  <p className="font-display text-3xl font-extrabold text-primary">91</p>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Readiness</p>
                </div>
              </div>
              <div className="mt-5 space-y-3">
                {[
                  { k: 'Pre-training', v: 94, c: 'bg-primary' },
                  { k: 'Go-live modules', v: 88, c: 'bg-violet-400' },
                  { k: 'Post-training', v: 91, c: 'bg-primary' },
                ].map((b) => (
                  <div key={b.k}>
                    <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                      <span>{b.k}</span>
                      <span>{b.v}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className={cn('h-full rounded-full transition-all', b.c)} style={{ width: `${b.v}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-10 grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-8">
            {[
              { n: '12k+', l: 'People onboarded' },
              { n: '3×', l: 'Faster ramp' },
              { n: '94%', l: 'Programs completed' },
            ].map((s) => (
              <div key={s.l} className="text-center">
                <p className="font-display text-xl font-extrabold text-primary">{s.n}</p>
                <p className="mt-1 text-[11px] text-slate-500">{s.l}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Right: sign in ── */}
        <div className="relative flex min-h-screen flex-col justify-center bg-[#0D1117] px-5 py-16 sm:px-8 sm:py-20 lg:min-h-0 lg:overflow-y-auto lg:py-14 lg:pl-10 lg:pr-12">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 opacity-50"
            style={{
              background:
                'radial-gradient(60% 50% at 85% 12%, rgba(45,212,191,0.08) 0%, transparent 55%), radial-gradient(40% 40% at 10% 80%, rgba(99,102,241,0.06) 0%, transparent 50%)',
            }}
          />

          <Button variant="ghost" className="absolute left-4 top-5 sm:left-6 sm:top-6 lg:left-8 lg:top-8" asChild>
            <Link href="/" className="text-slate-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" />
              Home
            </Link>
          </Button>

          <div className="mx-auto w-full max-w-[400px] space-y-6 pt-10 lg:pt-0">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="font-display text-xl font-extrabold text-white">
                Sales<span className="text-primary">Nest</span>
              </span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Sign in</p>
              <h2 className="font-display text-balance text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Welcome back
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">Use your work email — pick up where you left off.</p>
            </div>

            {isLocalMode && <Alert variant="warn">Local development: use email and password only (OAuth disabled).</Alert>}
            {message && <Alert variant="ok">{message}</Alert>}
            {searchParams.get('error') && <Alert variant="error">{searchParams.get('error')}</Alert>}
            {authOriginMismatch && <Alert variant="warn">{authOriginMismatch}</Alert>}
            {error && <Alert variant="error">{error}</Alert>}

            {!isLocalMode && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-12 w-full border-slate-200 bg-white text-base font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
                  onClick={handleGoogle}
                  disabled={googleLoading || loading}
                >
                  {googleLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <AuthGoogleGlyph className="h-5 w-5" />
                      Continue with Google
                    </>
                  )}
                </Button>
                <AuthEmailSeparator />
              </>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="oc-email" className="text-xs font-semibold text-slate-400">
                  Work email
                </label>
                <Input
                  id="oc-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  disabled={loading}
                  placeholder="name@company.com"
                  className="h-12 border-white/10 bg-white/[0.04] text-white placeholder:text-slate-600"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="oc-pw" className="text-xs font-semibold text-slate-400">
                    Password
                  </label>
                  <Link href="/auth/forgot-password" className="text-xs font-medium text-primary hover:underline">
                    Forgot?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="oc-pw"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    disabled={loading}
                    placeholder="••••••••"
                    className="h-12 border-white/10 bg-white/[0.04] pr-11 text-white placeholder:text-slate-600"
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:bg-white/5 hover:text-slate-300"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw((v) => !v)}
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" size="lg" className="h-12 w-full text-base font-bold" disabled={loading}>
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Sign in</>}
              </Button>
            </form>

            <p className="flex items-center justify-center gap-2 text-center text-xs text-slate-500">
              <span aria-hidden>🔒</span>
              Secure sign-in · Encrypted in transit
            </p>

            <div className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-transparent to-violet-500/5 p-5 sm:p-6">
              <div className="flex gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Sparkles className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">New here?</p>
                  <p className="text-sm leading-relaxed text-slate-300">
                    Start guided onboarding — we&apos;ll capture your industry, team shape, and training paths so your
                    workspace isn&apos;t empty on day one.
                  </p>
                  <Button variant="outline" size="lg" className="mt-3 w-full border-primary/40 text-primary hover:bg-primary/10 sm:w-auto" asChild>
                    <Link href="/onboarding">Start onboarding →</Link>
                  </Button>
                </div>
              </div>
            </div>

            <p className="text-center text-xs text-slate-500">
              By continuing you agree to{' '}
              <a href="mailto:info@salesnest.org?subject=Terms" className="text-slate-400 underline underline-offset-2 hover:text-white">
                Terms
              </a>{' '}
              ·{' '}
              <a href="mailto:info@salesnest.org?subject=Privacy" className="text-slate-400 underline underline-offset-2 hover:text-white">
                Privacy
              </a>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
