function errorText(error: unknown): string {
  if (error == null) return ''
  if (typeof error === 'string') return error.trim()
  if (typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message.trim()
  }
  return ''
}

function isTechnicalMessage(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('gotrueclient') ||
    lower.includes('supabase.co') ||
    lower.includes('err_name_not_resolved') ||
    lower.includes('typeerror') ||
    lower.includes('storage key') ||
    message.length > 140
  )
}

/**
 * Maps auth / session errors to short copy safe to show in the UI.
 */
export function formatAuthErrorForUser(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const raw = errorText(error)
  if (!raw) return fallback

  const lower = raw.toLowerCase()

  if (lower.includes('multiple gotrueclient') || lower.includes('storage key')) {
    return 'You have SalesNest open in another tab. Refresh this page to stay signed in.'
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_name_not_resolved') ||
    lower.includes('load failed')
  ) {
    return "We couldn't reach sign-in. Check your connection and try again."
  }
  if (lower.includes('user is banned') || lower.includes('banned_until')) {
    return 'This account is temporarily locked. Contact your workspace admin or support.'
  }
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid email or password') ||
    lower.includes('email or password') ||
    lower.includes('wrong password') ||
    lower.includes('incorrect password') ||
    (lower.includes('invalid') &&
      (lower.includes('credential') || lower.includes('credentials')))
  ) {
    return 'Email or password is incorrect. Please try again.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email before signing in.'
  }
  if (lower.includes('invalid refresh token') || lower.includes('session expired')) {
    return 'Your session expired. Please sign in again.'
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists.'
  }
  if (
    lower.includes('password') &&
    (lower.includes('update') ||
      lower.includes('change') ||
      lower.includes('set') ||
      lower.includes('same') ||
      lower.includes('weak') ||
      lower.includes('at least') ||
      lower.includes('should be') ||
      lower.includes('too short'))
  ) {
    return 'Could not update your password. Please try again.'
  }
  if (isTechnicalMessage(raw)) {
    return fallback
  }

  return raw
}
