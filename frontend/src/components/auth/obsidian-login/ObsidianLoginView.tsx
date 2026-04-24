'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuthStore, isLocalMode } from '@/store/authStore'
import { Loader2, Eye, EyeOff, ArrowLeft } from 'lucide-react'
import { Cursor } from '@/components/ui/Cursor'
import styles from './ObsidianLogin.module.css'

function passwordScore(pw: string): number {
  let s = 0
  if (pw.length >= 8) s++
  if (/[0-9]/.test(pw)) s++
  if (/[A-Z]/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw)) s++
  return s
}

export function ObsidianLoginView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get('redirect')
  const message = searchParams.get('message')
  const { signIn, signUp, signInWithGoogle, initialize, initialized } = useAuthStore()

  const [tab, setTab] = useState<'signin' | 'create'>('signin')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [createPassword, setCreatePassword] = useState('')
  const [googleLoading, setGoogleLoading] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [authOriginMismatch, setAuthOriginMismatch] = useState<string | null>(null)
  const [emailConfirmSentTo, setEmailConfirmSentTo] = useState<string | null>(null)

  useEffect(() => {
    if (!initialized) initialize()
  }, [initialized, initialize])

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t === 'create') setTab('create')
  }, [searchParams])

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setEmailConfirmSentTo(null)
    const { error: err, needsEmailConfirmation } = await signUp(loginEmail, createPassword, fullName)
    if (err) {
      setError(err.message || 'Failed to create account')
      setLoading(false)
    } else if (needsEmailConfirmation) {
      setEmailConfirmSentTo(loginEmail.trim())
      setLoading(false)
    } else {
      try {
        sessionStorage.removeItem('sn-login-anim-played')
      } catch {
        // ignore
      }
      router.push(redirectTo || '/onboarding')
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

  const pwScore = passwordScore(createPassword)

  return (
    <div className="obsidian-cosmos min-h-screen">
      <Cursor />
      <div className={styles.page}>
          <div className={styles.left}>
            <div className={styles.gridBg} aria-hidden />
            <div className={styles.orbTeal} aria-hidden />
            <div className={styles.orbPurple} aria-hidden />

            <Link href="/" className={styles.back}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back to home
            </Link>

            <div className={styles.mid}>
              <div className={styles.logoRow}>
                Sales<span>Nest</span>
              </div>
              <h1 className={styles.headline}>
                Train smarter. <span>Close more.</span>
              </h1>
              <p className={styles.lede}>
                AI roleplay, real-time scoring, and manager-ready reporting — so ramp time drops and quota confidence
                rises.
              </p>

              <div className={styles.scoreCard}>
                <div className={styles.scoreTop}>
                  <div>
                    <div className={styles.scoreName}>Jamie D.</div>
                    <div className={styles.scoreMeta}>Account Executive · Week 3</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className={styles.scoreBig}>91</div>
                    <div className={styles.scoreLbl}>Score</div>
                  </div>
                </div>
                {[
                  { k: 'Objections', v: 88, c: 'var(--teal)' },
                  { k: 'Tone', v: 95, c: 'var(--purple)' },
                  { k: 'Closing', v: 82, c: 'var(--amber)' },
                  { k: 'Discovery', v: 90, c: 'var(--teal)' },
                ].map((b) => (
                  <div key={b.k} className={styles.barBlock}>
                    <div className={styles.barHead}>
                      <span>{b.k}</span>
                      <span>{b.v}%</span>
                    </div>
                    <div className={styles.barTrack}>
                      <div className={styles.barFill} style={{ width: `${b.v}%`, background: b.c }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.statsRow}>
              <div className={styles.statCell}>
                <div className={styles.statNum}>12k+</div>
                <div className={styles.statCap}>Reps trained</div>
              </div>
              <div className={styles.statCell}>
                <div className={styles.statNum}>3×</div>
                <div className={styles.statCap}>Faster ramp</div>
              </div>
              <div className={styles.statCell}>
                <div className={styles.statNum}>94%</div>
                <div className={styles.statCap}>Completion</div>
              </div>
            </div>
          </div>

          <div className={styles.right}>
            <div className={styles.inner}>
              <div className={styles.mobileBrand}>
                <div className={styles.logoRow}>
                  Sales<span>Nest</span>
                </div>
              </div>

              <div className={styles.formWrap}>
                <p
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.22em',
                    textTransform: 'uppercase',
                    color: 'var(--teal)',
                    marginBottom: 8,
                  }}
                >
                  Sign in
                </p>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '28px',
                    fontWeight: 800,
                    letterSpacing: '-0.03em',
                    marginBottom: 8,
                  }}
                >
                  Access your workspace
                </h2>
                <p style={{ fontSize: '14px', color: 'var(--text-40)', fontWeight: 300, marginBottom: 20 }}>
                  Pick up right where you left off.
                </p>

                {isLocalMode && (
                  <div className={`${styles.alert} ${styles.alertWarn}`}>
                    Local development: use email and password only (OAuth disabled).
                  </div>
                )}
                {message && <div className={`${styles.alert} ${styles.alertOk}`}>{message}</div>}
                {searchParams.get('error') && (
                  <div className={`${styles.alert} ${styles.alertError}`}>{searchParams.get('error')}</div>
                )}
                {authOriginMismatch && <div className={`${styles.alert} ${styles.alertWarn}`}>{authOriginMismatch}</div>}

                <div className={styles.tabs}>
                  <button
                    type="button"
                    className={`${styles.tab} ${tab === 'signin' ? styles.tabActive : ''}`}
                    onClick={() => {
                      setTab('signin')
                      setError(null)
                      setEmailConfirmSentTo(null)
                    }}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    className={`${styles.tab} ${tab === 'create' ? styles.tabActive : ''}`}
                    onClick={() => {
                      setTab('create')
                      setError(null)
                      setEmailConfirmSentTo(null)
                    }}
                  >
                    Create account
                  </button>
                </div>

                {emailConfirmSentTo && (
                  <div className={`${styles.alert} ${styles.alertOk}`} role="status">
                    We sent a confirmation link to <strong>{emailConfirmSentTo}</strong>. Open the email to verify your
                    address, then return here and sign in.
                  </div>
                )}

                {!isLocalMode && (
                  <>
                    <button type="button" className={styles.googleBtn} onClick={handleGoogle} disabled={googleLoading || loading}>
                      {googleLoading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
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
                      )}
                      {googleLoading ? 'Redirecting…' : 'Continue with Google'}
                    </button>
                    <div className={styles.divider}>or use work email</div>
                  </>
                )}

                {tab === 'signin' ? (
                  <form onSubmit={handleLogin}>
                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="oc-email">
                        Work email
                      </label>
                      <input
                        id="oc-email"
                        className={styles.input}
                        type="email"
                        autoComplete="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        disabled={loading}
                        placeholder="name@company.com"
                      />
                    </div>
                    <div className={styles.field}>
                      <div className={styles.rowBetween}>
                        <label className={styles.label} htmlFor="oc-pw">
                          Password
                        </label>
                        <Link href="/auth/forgot-password" className={styles.forgot}>
                          Forgot?
                        </Link>
                      </div>
                      <div className={styles.inputWrap}>
                        <input
                          id="oc-pw"
                          className={styles.input}
                          style={{ paddingRight: 40 }}
                          type={showPw ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          disabled={loading}
                          placeholder="••••••••"
                        />
                        <button
                          type="button"
                          className={styles.eye}
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPw((v) => !v)}
                        >
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
                    <button type="submit" className={styles.submit} disabled={loading}>
                      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Sign in →</>}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleCreate}>
                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="oc-name">
                        Full name
                      </label>
                      <input
                        id="oc-name"
                        className={styles.input}
                        type="text"
                        autoComplete="name"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        disabled={loading}
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="oc-cemail">
                        Work email
                      </label>
                      <input
                        id="oc-cemail"
                        className={styles.input}
                        type="email"
                        autoComplete="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        disabled={loading}
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="oc-cpw">
                        Password
                      </label>
                      <div className={styles.inputWrap}>
                        <input
                          id="oc-cpw"
                          className={styles.input}
                          style={{ paddingRight: 40 }}
                          type={showPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={createPassword}
                          onChange={(e) => setCreatePassword(e.target.value)}
                          disabled={loading}
                        />
                        <button type="button" className={styles.eye} onClick={() => setShowPw((v) => !v)}>
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      <div className={styles.strength} aria-hidden>
                        {[0, 1, 2, 3].map((i) => {
                          const on = pwScore > i
                          const fill = !on
                            ? ''
                            : pwScore === 1
                              ? styles.segWeak
                              : pwScore === 2
                                ? styles.segMid
                                : pwScore === 3
                                  ? styles.segOn3
                                  : styles.segOn4
                          return <div key={i} className={`${styles.seg} ${fill}`} />
                        })}
                      </div>
                    </div>
                    {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
                    <button type="submit" className={styles.submit} disabled={loading}>
                      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Create account →</>}
                    </button>
                  </form>
                )}

                <p className={styles.hint}>🔒 Secure sign-in. Work email only. Encrypted in transit.</p>

                <div className={styles.bottomStrip}>
                  <div>
                    <p style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-40)' }}>
                      New here?
                    </p>
                    <p style={{ fontSize: '13px', color: 'var(--text-40)', marginTop: 4 }}>
                      Start onboarding to set your vertical.
                    </p>
                  </div>
                  <Link href="/onboarding" className={styles.onbLink}>
                    Start onboarding →
                  </Link>
                </div>

                <p className={styles.legal}>
                  By continuing you agree to{' '}
                  <a href="mailto:info@salesnest.org?subject=Terms" className={styles.legalLink}>
                    Terms
                  </a>{' '}
                  ·{' '}
                  <a href="mailto:info@salesnest.org?subject=Privacy" className={styles.legalLink}>
                    Privacy
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
    </div>
  )
}
