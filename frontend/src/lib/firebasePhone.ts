import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth'

let verifier: RecaptchaVerifier | null = null

export function firebasePhoneConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  )
}

function firebaseApp(): FirebaseApp {
  if (getApps().length > 0) return getApps()[0]
  return initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  })
}

function firebaseAuth(): Auth {
  return getAuth(firebaseApp())
}

export async function sendFirebasePhoneCode(phoneE164: string, container: HTMLElement): Promise<ConfirmationResult> {
  if (!firebasePhoneConfigured()) {
    throw new Error('Phone texts need the Firebase web config before they can be sent.')
  }
  if (verifier) {
    verifier.clear()
    verifier = null
  }
  const auth = firebaseAuth()
  verifier = new RecaptchaVerifier(auth, container, { size: 'invisible' })
  try {
    return await signInWithPhoneNumber(auth, phoneE164, verifier)
  } catch (err) {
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
