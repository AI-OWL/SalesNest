/** True when the string is a plausible public company site URL (http(s), host with a dot). */
export function isValidCompanyWebsiteUrl(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  const href = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, '');
    if (!host || !host.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}
