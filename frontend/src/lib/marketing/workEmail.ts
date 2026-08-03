/** Domains we treat as personal / consumer , pricing form expects a work address. */
const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'protonmail.com',
  'proton.me',
  'pm.me',
  'gmx.com',
  'gmx.net',
  'yandex.com',
  'yandex.ru',
  'mail.com',
  'zoho.com',
  'hey.com',
  'fastmail.com',
  'duck.com',
  'tutanota.com',
  'tuta.io',
])

export function emailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase()
  const at = trimmed.lastIndexOf('@')
  if (at < 1 || at === trimmed.length - 1) return null
  return trimmed.slice(at + 1)
}

/** True if the address uses a known personal provider (not suitable for B2B pricing). */
export function isPersonalEmailDomain(email: string): boolean {
  const domain = emailDomain(email)
  if (!domain) return true
  return PERSONAL_EMAIL_DOMAINS.has(domain)
}
