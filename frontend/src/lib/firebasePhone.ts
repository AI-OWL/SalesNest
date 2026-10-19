import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth'

let verifier: RecaptchaVerifier | null = null

const LOG = '[firebasePhone]'

function mask(value: string | undefined): string {
  if (!value) return '(missing)'
  if (value.length <= 8) return `${value.slice(0, 2)}…`
  return `${value.slice(0, 6)}…${value.slice(-4)} (len ${value.length})`
}

function maskPhone(phone: string): string {
  return phone.length > 4 ? `${phone.slice(0, 3)}…${phone.slice(-2)}` : phone
}

export function logFirebaseError(stage: string, err: unknown) {
  const e = (err && typeof err === 'object' ? err : {}) as {
    code?: unknown
    message?: unknown
    customData?: unknown
    name?: unknown
  }
  console.error(`${LOG} ${stage} failed`, {
    code: e.code,
    name: e.name,
    message: e.message,
    customData: e.customData,
    origin: typeof window !== 'undefined' ? window.location.origin : '(ssr)',
    hint: hintFor(String(e.code ?? '')),
    raw: err,
  })
}

function hintFor(code: string): string | undefined {
  switch (code) {
    case 'auth/invalid-app-credential':
      return 'reCAPTCHA token rejected. Check: this origin is in Firebase Auth > Settings > Authorized domains (localhost / 127.0.0.1), the API key allows this referrer and the Identity Toolkit API, and reCAPTCHA Enterprise / phone app check is not enforcing a missing key.'
    case 'auth/invalid-api-key':
      return 'NEXT_PUBLIC_FIREBASE_API_KEY is wrong or restricted.'
    case 'auth/unauthorized-domain':
      return 'Add this origin to Firebase Auth > Settings > Authorized domains.'
    case 'auth/operation-not-allowed':
      return 'Enable Phone provider in Firebase Auth > Sign-in method.'
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA response invalid/expired or domain not authorized.'
    case 'auth/billing-not-enabled':
      return 'Phone auth needs the Blaze plan on this Firebase project.'
    default:
      return undefined
  }
}

export function firebasePhoneConfigured(): boolean {
  const ok = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  )
  if (!ok) {
    console.warn(`${LOG} config incomplete`, {
      apiKey: mask(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '(missing)',
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '(missing)',
      appId: mask(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
    })
  }
  return ok
}

function firebaseApp(): FirebaseApp {
  if (getApps().length > 0) return getApps()[0]
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  }
  console.info(`${LOG} initializeApp`, {
    apiKey: mask(config.apiKey),
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: mask(config.appId),
    origin: window.location.origin,
  })
  return initializeApp(config)
}

function firebaseAuth(): Auth {
  return getAuth(firebaseApp())
}

export async function sendFirebasePhoneCode(phoneE164: string, container: HTMLElement): Promise<ConfirmationResult> {
  console.info(`${LOG} send start`, { phone: maskPhone(phoneE164), containerId: container.id })
  if (!firebasePhoneConfigured()) {
    throw new Error('Phone texts need the Firebase web config before they can be sent.')
  }
  if (verifier) {
    console.info(`${LOG} clearing previous reCAPTCHA verifier`)
    verifier.clear()
    verifier = null
  }
  const auth = firebaseAuth()
  verifier = new RecaptchaVerifier(auth, container, {
    size: 'invisible',
    callback: () => console.info(`${LOG} reCAPTCHA solved`),
    'expired-callback': () => console.warn(`${LOG} reCAPTCHA expired`),
  })
  try {
    const widgetId = await verifier.render()
    console.info(`${LOG} reCAPTCHA rendered`, { widgetId })
  } catch (err) {
    logFirebaseError('reCAPTCHA render', err)
    verifier.clear()
    verifier = null
    throw new Error(firebasePhoneMessage(err))
  }
  try {
    const started = performance.now()
    const confirmation = await signInWithPhoneNumber(auth, phoneE164, verifier)
    console.info(`${LOG} SMS sent`, {
      verificationId: mask(confirmation.verificationId),
      ms: Math.round(performance.now() - started),
    })
    return confirmation
  } catch (err) {
    logFirebaseError('signInWithPhoneNumber', err)
    verifier.clear()
    verifier = null
    throw new Error(firebasePhoneMessage(err))
  }
}

export function firebasePhoneMessage(err: unknown): string {
  const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
  if (code === 'auth/invalid-phone-number') return 'That mobile number is not valid for a text.'
  if (code === 'auth/too-many-requests') return 'Too many texts to that number. Wait a little, then resend.'
  if (code === 'auth/operation-not-allowed') return 'Phone sign-in is not turned on in the Firebase project yet.'
  if (code === 'auth/quota-exceeded') return 'The Firebase text quota is used up for this project.'
  if (code === 'auth/captcha-check-failed' || code === 'auth/missing-client-identifier') {
    return 'The browser check failed. Refresh the page and try the text again.'
  }
  if (code === 'auth/invalid-verification-code') return 'The mobile code does not match.'
  if (code === 'auth/code-expired') return 'That mobile code expired. Resend it.'
  if (err instanceof Error && err.message) return err.message
  return 'The text could not be sent. Try again.'
}
