/**
 * Public inbox for `mailto:` links on the marketing site (e.g. Request a demo).
 * Set `NEXT_PUBLIC_CONTACT_INBOX_EMAIL` in env for production.
 */
export function getContactInboxEmail(): string {
  const v = process.env.NEXT_PUBLIC_CONTACT_INBOX_EMAIL?.trim()
  if (v) return v
  return 'hello@salesnest.ai'
}
