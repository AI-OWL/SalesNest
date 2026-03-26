/**
 * Single mailto recipient for public contact flows:
 * Help Center, Teams / Contact sales, and landing “Request a demo”.
 *
 * Set in `.env.local` (and production env):
 *   NEXT_PUBLIC_CONTACT_INBOX=you@yourdomain.com
 */
export function getContactInboxEmail(): string {
  const fromEnv = process.env.NEXT_PUBLIC_CONTACT_INBOX?.trim();
  if (fromEnv) return fromEnv;
  return 'sales@salesnest.com';
}
