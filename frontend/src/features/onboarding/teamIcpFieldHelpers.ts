/** Format / parse ICP primary buyer fields stored in team onboarding drafts. */

export function formatPrimaryBuyerPersona(role: string, cares: string): string {
  const r = role.trim();
  const c = cares.trim();
  if (r && c) return `Role: ${r}\nFirst-call priorities: ${c}`;
  return r || c;
}

export function parsePrimaryBuyerPersona(
  stored: string,
  splitRole?: string,
  splitCares?: string,
): { role: string; cares: string } {
  const sr = (splitRole ?? '').trim();
  const sc = (splitCares ?? '').trim();
  if (sr || sc) return { role: sr, cares: sc };

  const t = stored.trim();
  if (!t) return { role: '', cares: '' };

  const roleMatch = t.match(/^Role:\s*(.+?)(?:\n|$)/im);
  const caresMatch = t.match(/First-call priorities:\s*([\s\S]+)/i);
  if (roleMatch || caresMatch) {
    return {
      role: (roleMatch?.[1] ?? '').trim(),
      cares: (caresMatch?.[1] ?? '').trim(),
    };
  }

  return { role: t, cares: '' };
}

/** Each non-empty line must be `objection | how you handle it`. */
export function objectionsStepValid(text: string): boolean {
  const lines = text
    .trim()
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 1) return false;
  return lines.every((line) => {
    const idx = line.indexOf('|');
    if (idx < 0) return false;
    const left = line.slice(0, idx).trim();
    const right = line.slice(idx + 1).trim();
    return left.length >= 3 && right.length >= 5;
  });
}

export function primaryBuyerStepValid(role: string, cares: string): boolean {
  return role.trim().length >= 3 && cares.trim().length >= 10;
}
