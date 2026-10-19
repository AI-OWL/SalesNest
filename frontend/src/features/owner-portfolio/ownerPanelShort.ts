/**
 * Owner KPI panel copy: short, plain language, no em dashes or hyphenated phrasing.
 */
export function ownerPanelFriendlyText(text: string): string {
  let t = text.replace(/\s+/g, ' ').trim();
  if (!t) return t;

  t = t
    .replace(/\s*[—–]\s*/g, '. ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/(\p{L})-(\p{L})/gu, '$1 $2')
    .replace(/\s+\./g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,/g, ',')
    .trim();

  if (t.endsWith(',')) t = t.slice(0, -1).trim();
  return t;
}

/** One-line owner panel copy — keeps KPI drawers scannable. */
export function shortOwnerCopy(text: string, max = 112): string {
  const t = ownerPanelFriendlyText(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = (lastSpace > max * 0.55 ? cut.slice(0, lastSpace) : cut).trimEnd();
  return `${base}…`;
}

export function ownerPanelLede(parts: Array<string | null | undefined>, max = 112): string {
  const joined = parts.map((p) => (p ?? '').trim()).filter(Boolean).join('. ');
  return shortOwnerCopy(joined, max);
}
