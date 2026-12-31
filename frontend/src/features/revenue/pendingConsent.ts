/** Holds an MCP authorization request across sign-in, which can drop the return URL. */
const KEY = 'sn-mcp-consent';
const TTL = 10 * 60_000;

export function holdConsent(request: string) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ request, at: Date.now() })); } catch { /* storage blocked */ }
}

export function takeConsent(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    const { request, at } = JSON.parse(raw);
    return typeof request === 'string' && Date.now() - at < TTL ? `/mcp/authorize?request=${encodeURIComponent(request)}` : null;
  } catch { return null; }
}
